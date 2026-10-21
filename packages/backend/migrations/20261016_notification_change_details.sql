-- Apply AFTER 20261016_session_notifications.sql. Historical notices keep their original message.
BEGIN;
ALTER TABLE public.notification ADD COLUMN IF NOT EXISTS details jsonb;

-- Store only the public session fields needed to describe a change, including after deletion.
CREATE OR REPLACE FUNCTION public.notification_session_snapshot(p_session public."session")
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $function$
  SELECT jsonb_build_object(
    'title', coalesce(nullif(btrim(p_session.title), ''), nullif(btrim(p_session.topic), ''), 'Untitled session'),
    'courseID', p_session."courseID",
    'course', (SELECT nullif(concat_ws(' ', nullif(btrim(c.department), ''), nullif(btrim(c.number), '')), '') FROM public.course c WHERE c.id = p_session."courseID"),
    'startsAt', p_session."startsAt", 'isVirtual', p_session."isVirtual", 'location', p_session.location,
    'maxSize', p_session."maxSize", 'topic', p_session.topic, 'description', p_session.description
  );
$function$;
REVOKE ALL ON FUNCTION public.notification_session_snapshot(public."session") FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notification_session_snapshot(public."session") TO service_role;

CREATE OR REPLACE FUNCTION public.notify_session_edited()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $function$
DECLARE
  previous jsonb := public.notification_session_snapshot(OLD);
  current_values jsonb := public.notification_session_snapshot(NEW);
  changes jsonb := '[]'::jsonb;
  changed_field text;
  summaries text[] := ARRAY[]::text[];
  before_text text;
  after_text text;
BEGIN
  FOREACH changed_field IN ARRAY ARRAY['title', 'course', 'startsAt', 'isVirtual', 'location', 'maxSize', 'topic', 'description'] LOOP
    IF (CASE WHEN changed_field = 'course' THEN previous->'courseID' ELSE previous->changed_field END)
       IS DISTINCT FROM (CASE WHEN changed_field = 'course' THEN current_values->'courseID' ELSE current_values->changed_field END) THEN
      -- Creation uses the same text for title and topic; describe that rename once.
      IF changed_field = 'topic' AND OLD.topic IS NOT DISTINCT FROM OLD.title AND NEW.topic IS NOT DISTINCT FROM NEW.title THEN
        CONTINUE;
      END IF;
      changes := changes || jsonb_build_array(jsonb_build_object('field', changed_field, 'old', previous->changed_field, 'new', current_values->changed_field));
      before_text := coalesce(previous->>changed_field, 'not provided');
      after_text := coalesce(current_values->>changed_field, 'not provided');
      summaries := array_append(summaries, format('%s changed from %s to %s',
        CASE changed_field WHEN 'title' THEN 'Title' WHEN 'course' THEN 'Course' WHEN 'startsAt' THEN 'Time'
          WHEN 'isVirtual' THEN 'Virtual format' WHEN 'location' THEN 'Location' WHEN 'maxSize' THEN 'Group size'
          WHEN 'topic' THEN 'Topic' ELSE 'Details' END, before_text, after_text));
    END IF;
  END LOOP;
  IF jsonb_array_length(changes) > 0 THEN
    INSERT INTO public.notification ("userID", type, message, read, "createdAt", "sessionID", details)
      SELECT "userID", 'session_edited',
        format('Your session “%s” was updated: %s.', previous->>'title', array_to_string(summaries, '; ')),
        false, statement_timestamp(), NEW.id,
        jsonb_build_object('sessionTitle', previous->>'title', 'before', previous, 'after', current_values, 'changes', changes)
      FROM public."sessionMember" WHERE "sessionID" = NEW.id AND "userID" IS DISTINCT FROM NEW."creatorID";
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.notify_session_edited() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_session_edited() TO service_role;

CREATE OR REPLACE FUNCTION public.manage_study_session(
  p_session_id uuid,
  p_actor_id uuid,
  p_action text,
  p_details jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  target public."session"%ROWTYPE;
  course_id uuid;
  start_time timestamptz;
  capacity integer;
  virtual boolean;
  member_count bigint;
BEGIN
  IF p_session_id IS NULL OR p_actor_id IS NULL OR p_action IS NULL
     OR p_action NOT IN ('edit', 'cancel', 'delete') THEN
    RAISE SQLSTATE '22023' USING MESSAGE = 'Invalid management request.';
  END IF;
  -- Same lock order as set_study_session_membership: capacity edits serialize with joins.
  SELECT * INTO target FROM public."session" WHERE id = p_session_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE SQLSTATE 'PT404' USING MESSAGE = 'Session not found.';
  END IF;
  IF target."creatorID" IS DISTINCT FROM p_actor_id THEN
    RAISE SQLSTATE 'PT403' USING MESSAGE = 'Only the host can manage this session.';
  END IF;

  -- Cancel and Delete are aliases for the same permanent removal.
  IF p_action IN ('cancel', 'delete') THEN
    -- Capture recipients before deleting membership rows, in the same transaction.
    INSERT INTO public.notification ("userID", type, message, read, "createdAt", details)
      SELECT "userID", 'session_cancelled',
        format('Your session “%s”%s was cancelled.', coalesce(nullif(btrim(target.title), ''), nullif(btrim(target.topic), ''), 'Untitled session'),
          CASE WHEN target."startsAt" IS NOT NULL AND isfinite(target."startsAt") THEN ' on ' || to_char(target."startsAt" AT TIME ZONE 'UTC', 'Mon DD, YYYY HH12:MI AM') || ' UTC' ELSE '' END),
        false, statement_timestamp(), jsonb_build_object('sessionTitle', public.notification_session_snapshot(target)->>'title', 'startsAt', target."startsAt")
      FROM public."sessionMember" WHERE "sessionID" = p_session_id AND "userID" IS DISTINCT FROM p_actor_id;
    -- Older edit/reminder notices remain readable but cannot link to a deleted session.
    UPDATE public.notification SET "sessionID" = NULL WHERE "sessionID" = p_session_id;
    DELETE FROM public.message WHERE "sessionID" = p_session_id;
    DELETE FROM public."sessionMember" WHERE "sessionID" = p_session_id;
    DELETE FROM public."session" WHERE id = p_session_id;
    RETURN jsonb_build_object('id', p_session_id, 'deleted', true);
  END IF;

  IF p_details IS NULL OR jsonb_typeof(p_details) IS DISTINCT FROM 'object' THEN
    RAISE SQLSTATE '22023' USING MESSAGE = 'Invalid session details.';
  END IF;
  course_id := (p_details->>'courseID')::uuid;
  start_time := (p_details->>'startsAt')::timestamptz;
  capacity := (p_details->>'maxSize')::integer;
  virtual := (p_details->>'isVirtual')::boolean;
  IF course_id IS NULL OR start_time IS NULL OR NOT isfinite(start_time)
     OR start_time <= clock_timestamp() OR capacity IS NULL OR capacity < 2 OR capacity > 32767
     OR virtual IS NULL OR coalesce(btrim(p_details->>'title'), '') = ''
     OR (NOT virtual AND coalesce(btrim(p_details->>'location'), '') = '') THEN
    RAISE SQLSTATE '22023' USING MESSAGE = 'Invalid session details.';
  END IF;
  PERFORM 1 FROM public.course WHERE id = course_id FOR KEY SHARE;
  IF NOT FOUND THEN
    RAISE SQLSTATE 'PT409' USING MESSAGE = 'Course no longer exists.';
  END IF;
  -- An existing host may edit the original course after unenrolling; changes require enrollment.
  IF course_id IS DISTINCT FROM target."courseID" THEN
    PERFORM 1 FROM public."userCourse"
      WHERE "userID" = p_actor_id AND "courseID" = course_id FOR KEY SHARE;
    IF NOT FOUND THEN
      RAISE SQLSTATE 'PT409' USING MESSAGE = 'Enroll in the selected course first.';
    END IF;
  END IF;
  SELECT count(*) INTO member_count FROM public."sessionMember" WHERE "sessionID" = p_session_id;
  IF capacity < member_count THEN
    RAISE SQLSTATE 'PT412' USING MESSAGE = 'Capacity cannot be below current attendance.';
  END IF;
  UPDATE public."session" SET
    "courseID" = course_id, title = btrim(p_details->>'title'),
    topic = nullif(btrim(p_details->>'topic'), ''),
    description = nullif(btrim(p_details->>'description'), ''),
    "startsAt" = start_time, "isVirtual" = virtual, "maxSize" = capacity::smallint,
    location = CASE WHEN virtual THEN coalesce(nullif(btrim(p_details->>'location'), ''), 'Virtual')
      ELSE btrim(p_details->>'location') END,
    status = CASE WHEN target.status IN ('open', 'full')
      THEN CASE WHEN member_count >= capacity THEN 'full' ELSE 'open' END
      ELSE target.status END
    WHERE id = p_session_id RETURNING * INTO target;
  RETURN jsonb_build_object('id', target.id, 'status', target.status);
END;
$function$;

-- Express alone supplies the verified actor ID. Browser roles cannot impersonate a host.
REVOKE ALL ON FUNCTION public.manage_study_session(uuid, uuid, text, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.manage_study_session(uuid, uuid, text, jsonb)
  TO service_role;

CREATE OR REPLACE FUNCTION public.fetch_session_notifications(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $function$
DECLARE
  upcoming record;
  now_at timestamptz := statement_timestamp();
BEGIN
  IF p_user_id IS NULL THEN
    RAISE SQLSTATE '22023' USING MESSAGE = 'A notification recipient is required.';
  END IF;
  -- Use the same session-first lock order as joins and management. A concurrent
  -- cancellation/leave cannot create a reminder for an already-removed membership.
  FOR upcoming IN
    SELECT s.id, s.title, s.topic, s."startsAt"
    FROM public."session" s JOIN public."sessionMember" m ON m."sessionID" = s.id
    WHERE m."userID" = p_user_id AND s.status IN ('open', 'full')
      AND s."startsAt" > now_at AND s."startsAt" <= now_at + interval '24 hours'
    ORDER BY s.id FOR KEY SHARE OF s, m
  LOOP
    INSERT INTO public.notification ("userID", type, message, read, "createdAt", "sessionID", "dedupeKey", details)
      VALUES (p_user_id, 'session_upcoming',
        format('Your session “%s” starts on %s UTC (within 24 hours).', coalesce(nullif(btrim(upcoming.title), ''), nullif(btrim(upcoming.topic), ''), 'Untitled session'), to_char(upcoming."startsAt" AT TIME ZONE 'UTC', 'Mon DD, YYYY HH12:MI AM')),
        false, now_at, upcoming.id,
        'session-reminder:' || upcoming.id::text || ':' || extract(epoch FROM upcoming."startsAt")::text,
        jsonb_build_object('sessionTitle', coalesce(nullif(btrim(upcoming.title), ''), nullif(btrim(upcoming.topic), ''), 'Untitled session'), 'startsAt', upcoming."startsAt"))
      ON CONFLICT ("userID", "dedupeKey") WHERE "dedupeKey" IS NOT NULL DO NOTHING;
  END LOOP;
  RETURN jsonb_build_object(
    'notifications', coalesce((
      SELECT jsonb_agg(to_jsonb(n) ORDER BY n."createdAt" DESC NULLS LAST, n.id DESC)
      FROM (SELECT id, type, message, coalesce(read, false) AS read, "createdAt", "sessionID", details
        FROM public.notification WHERE "userID" = p_user_id) n
    ), '[]'::jsonb),
    'unreadCount', (SELECT count(*) FROM public.notification WHERE "userID" = p_user_id AND read IS DISTINCT FROM true)
  );
END;
$function$;
-- Recipient identity is supplied exclusively by Express after requireAuth.
REVOKE ALL ON FUNCTION public.fetch_session_notifications(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fetch_session_notifications(uuid) TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;

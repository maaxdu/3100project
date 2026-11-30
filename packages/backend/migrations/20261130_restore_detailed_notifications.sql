-- Run last to restore detailed notifications if an older migration replaced them.
-- Leaves manage_study_session (including the started-session lock) unchanged.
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


DROP TRIGGER IF EXISTS session_edited_notification ON public."session";
CREATE TRIGGER session_edited_notification AFTER UPDATE ON public."session"
  FOR EACH ROW EXECUTE FUNCTION public.notify_session_edited();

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

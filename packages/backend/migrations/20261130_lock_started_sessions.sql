-- Apply after 20261016_notification_change_details.sql. Preserves past session records.
BEGIN;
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

  -- Check the stored schedule under the row lock, not the requested new date.
  IF target."startsAt" <= clock_timestamp() THEN
    RAISE SQLSTATE 'PT410' USING MESSAGE = 'This session has already started and can no longer be edited or cancelled.';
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

NOTIFY pgrst, 'reload schema';
COMMIT;

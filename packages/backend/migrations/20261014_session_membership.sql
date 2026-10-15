-- Apply after 20261014_create_study_sessions.sql. No existing records are changed here.
BEGIN;

CREATE OR REPLACE FUNCTION public.set_study_session_membership(
  p_session_id uuid,
  p_user_id uuid,
  p_action text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  target public."session"%ROWTYPE;
  member_count bigint;
  already_joined boolean;
BEGIN
  IF p_session_id IS NULL OR p_user_id IS NULL
     OR p_action IS NULL OR p_action NOT IN ('join', 'leave') THEN
    RAISE SQLSTATE '22023' USING MESSAGE = 'Invalid membership request.';
  END IF;

  -- All application join/leave requests lock the same session row first.
  -- The capacity check and insert therefore share one serialized transaction.
  SELECT * INTO target FROM public."session"
    WHERE id = p_session_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE SQLSTATE 'PT404' USING MESSAGE = 'Session not found.';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public."sessionMember"
      WHERE "sessionID" = p_session_id AND "userID" = p_user_id
  ) INTO already_joined;

  IF p_action = 'join' AND NOT already_joined THEN
    PERFORM 1 FROM public."user" WHERE id = p_user_id FOR KEY SHARE;
    IF NOT FOUND THEN
      RAISE SQLSTATE 'PT409' USING MESSAGE = 'Create your profile first.';
    END IF;
    IF target.status IS NULL OR target.status NOT IN ('open', 'full')
       OR target."startsAt" IS NULL OR NOT isfinite(target."startsAt")
       OR target."startsAt" <= clock_timestamp()
       OR target."maxSize" IS NULL OR target."maxSize" < 2 THEN
      RAISE SQLSTATE 'PT410' USING MESSAGE = 'This session cannot be joined.';
    END IF;
    SELECT count(*) INTO member_count FROM public."sessionMember"
      WHERE "sessionID" = p_session_id;
    IF member_count >= target."maxSize" THEN
      RAISE SQLSTATE 'PT412' USING MESSAGE = 'Session is full.';
    END IF;
    INSERT INTO public."sessionMember" ("sessionID", "userID")
      VALUES (p_session_id, p_user_id)
      ON CONFLICT ("sessionID", "userID") DO NOTHING;
  ELSIF p_action = 'leave' THEN
    IF target."creatorID" = p_user_id THEN
      RAISE SQLSTATE 'PT403' USING MESSAGE = 'The host cannot leave their own session.';
    END IF;
    DELETE FROM public."sessionMember"
      WHERE "sessionID" = p_session_id AND "userID" = p_user_id;
  END IF;

  SELECT count(*) INTO member_count FROM public."sessionMember"
    WHERE "sessionID" = p_session_id;
  -- Do not reopen cancelled/archived/unscheduled/past sessions.
  IF target.status IN ('open', 'full')
     AND target."startsAt" > clock_timestamp()
     AND target."maxSize" >= 2 THEN
    UPDATE public."session" SET status = CASE
      WHEN member_count >= target."maxSize" THEN 'full' ELSE 'open' END
      WHERE id = p_session_id
      RETURNING * INTO target;
  END IF;

  RETURN jsonb_build_object(
    'joined', EXISTS (SELECT 1 FROM public."sessionMember"
      WHERE "sessionID" = p_session_id AND "userID" = p_user_id),
    'memberCount', member_count,
    'status', target.status
  );
END;
$function$;

-- Only Express may supply p_user_id after validating the caller's Auth token.
REVOKE ALL ON FUNCTION public.set_study_session_membership(uuid, uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_study_session_membership(uuid, uuid, text)
  TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;

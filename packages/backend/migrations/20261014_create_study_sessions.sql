-- STEP 3: Review before running in the Supabase SQL editor.
-- Existing sessions retain NULL: their actual scheduled dates are unknown.
-- No changes to Auth, existing profile rows, RLS policies, or table grants.
BEGIN;

ALTER TABLE public."session"
  ADD COLUMN IF NOT EXISTS "startsAt" timestamptz;

COMMENT ON COLUMN public."session"."startsAt" IS
  'Scheduled start instant. NULL for legacy rows whose schedule is unknown.';

CREATE OR REPLACE FUNCTION public.create_study_session(
  p_creator_id uuid,
  p_course_id uuid,
  p_title text,
  p_starts_at timestamptz,
  p_is_virtual boolean,
  p_max_size integer,
  p_location text,
  p_description text,
  p_topic text
)
RETURNS public."session"
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  created_session public."session"%ROWTYPE;
BEGIN
  IF p_creator_id IS NULL OR p_course_id IS NULL
     OR p_title IS NULL OR btrim(p_title) = ''
     OR p_is_virtual IS NULL
     OR p_max_size IS NULL OR p_max_size < 2 OR p_max_size > 32767
     OR p_starts_at IS NULL OR NOT isfinite(p_starts_at)
     OR p_starts_at <= statement_timestamp()
     OR (NOT p_is_virtual AND (p_location IS NULL OR btrim(p_location) = '')) THEN
    RAISE SQLSTATE '22023' USING MESSAGE = 'Invalid session details.';
  END IF;

  -- Hold key-share locks until the RPC transaction ends so these records
  -- cannot be deleted between authorization and the two inserts.
  PERFORM 1 FROM public."user" WHERE id = p_creator_id FOR KEY SHARE;
  IF NOT FOUND THEN
    RAISE SQLSTATE 'PT409' USING MESSAGE = 'Create your profile first.';
  END IF;

  PERFORM 1 FROM public.course WHERE id = p_course_id FOR KEY SHARE;
  IF NOT FOUND THEN
    RAISE SQLSTATE 'PT404' USING MESSAGE = 'Course not found.';
  END IF;

  PERFORM 1 FROM public."userCourse"
    WHERE "userID" = p_creator_id AND "courseID" = p_course_id
    FOR KEY SHARE;
  IF NOT FOUND THEN
    RAISE SQLSTATE 'PT403' USING MESSAGE = 'Course enrollment is required.';
  END IF;

  INSERT INTO public."session" (
    "creatorID", "courseID", title, description, topic, location,
    "isVirtual", "maxSize", status, "startsAt"
  ) VALUES (
    p_creator_id, p_course_id, btrim(p_title),
    nullif(btrim(p_description), ''), nullif(btrim(p_topic), ''),
    CASE WHEN p_is_virtual THEN coalesce(nullif(btrim(p_location), ''), 'Virtual')
         ELSE btrim(p_location) END,
    p_is_virtual, p_max_size::smallint, 'open', p_starts_at
  ) RETURNING * INTO created_session;

  -- This insert shares the transaction with session creation. Any failure
  -- aborts both. The conflict clause also accommodates a host-membership trigger.
  INSERT INTO public."sessionMember" ("sessionID", "userID")
    VALUES (created_session.id, p_creator_id)
    ON CONFLICT ("sessionID", "userID") DO NOTHING;

  RETURN created_session;
END;
$function$;

-- p_creator_id is trusted ONLY because Express supplies the verified Auth ID.
-- Never grant this RPC to browser roles: they could otherwise impersonate a host.
REVOKE ALL ON FUNCTION public.create_study_session(
  uuid, uuid, text, timestamptz, boolean, integer, text, text, text
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_study_session(
  uuid, uuid, text, timestamptz, boolean, integer, text, text, text
) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;

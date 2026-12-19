-- Retire the organizer role. Every authenticated user can create and manage
-- forms they own; the admin role remains reserved for platform administration.

-- The role-protection trigger blocks non-admin role changes when auth.uid() is
-- null, so temporarily remove it while migrating legacy organizer profiles.
DROP TRIGGER IF EXISTS protect_profiles_role_trigger ON public.profiles;

UPDATE public.profiles
SET role = 'user', updated_at = now()
WHERE role::text = 'organizer';

ALTER TABLE public.profiles
  ALTER COLUMN role DROP DEFAULT;

ALTER TYPE user_role RENAME TO user_role_legacy;
CREATE TYPE user_role AS ENUM ('admin', 'user');

ALTER TABLE public.profiles
  ALTER COLUMN role TYPE user_role
  USING role::text::user_role;

ALTER TABLE public.profiles
  ALTER COLUMN role SET DEFAULT 'user';

DROP TYPE user_role_legacy;

CREATE TRIGGER protect_profiles_role_trigger
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_role();

CREATE OR REPLACE FUNCTION public.can_manage_form(p_user_id UUID, p_form_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  IF p_user_id IS NULL OR p_form_id IS NULL THEN
    RETURN false;
  END IF;

  IF public.is_admin(p_user_id) THEN
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.forms AS form
    WHERE form.id = p_form_id
      AND form.created_by = p_user_id
  ) OR EXISTS (
    SELECT 1
    FROM public.form_collaborators AS collaborator
    WHERE collaborator.form_id = p_form_id
      AND collaborator.user_id = p_user_id
      AND collaborator.role = 'editor'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP POLICY IF EXISTS "Organizers and Admins can create forms" ON public.forms;
DROP POLICY IF EXISTS "Authenticated users can create forms" ON public.forms;
CREATE POLICY "Authenticated users can create forms"
  ON public.forms FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = created_by);

CREATE OR REPLACE FUNCTION public.set_member_role(
  target_user_id UUID,
  target_role public.user_role
)
RETURNS VOID AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Only administrators can update member profiles.';
  END IF;
  IF target_role <> 'user' THEN
    RAISE EXCEPTION 'The organizer role has been retired.';
  END IF;
  IF target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot change your own role.';
  END IF;

  UPDATE public.profiles
  SET role = 'user', updated_at = now()
  WHERE id = target_user_id
    AND LOWER(email) <> LOWER('auraform27@gmail.com')
    AND role <> 'admin';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member not found or role cannot be changed.';
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DO $$
BEGIN
  IF to_regprocedure('public.request_organizer_access()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.request_organizer_access() FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regprocedure('public.review_organizer_access_request(uuid,boolean)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.review_organizer_access_request(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

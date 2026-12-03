-- Add professional status fields to the existing singleton profile.
-- Public users receive column-level access to these two fields only.

BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS professional_status TEXT,
  ADD COLUMN IF NOT EXISTS professional_status_visible BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_professional_status_check'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_professional_status_check
      CHECK (
        professional_status IS NULL
        OR professional_status IN ('employed', 'internship', 'available', 'freelance')
      );
  END IF;
END;
$$;

GRANT SELECT (professional_status, professional_status_visible)
  ON TABLE public.profiles TO anon;

NOTIFY pgrst, 'reload schema';

COMMIT;

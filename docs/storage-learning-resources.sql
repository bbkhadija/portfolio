-- Private Storage bucket for admin-managed learning resources.
-- Run after docs/supabase-setup.sql, which defines public.is_admin().

BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.is_admin()') IS NULL THEN
    RAISE EXCEPTION 'Learning resources storage setup requires public.is_admin().';
  END IF;
  IF pg_get_function_result('public.is_admin()'::regprocedure) <> 'boolean' THEN
    RAISE EXCEPTION 'public.is_admin() must return boolean.';
  END IF;
END;
$$;

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit
) VALUES (
  'learning-resources',
  'learning-resources',
  false,
  52428800
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    public = false,
    file_size_limit = EXCLUDED.file_size_limit;

DROP POLICY IF EXISTS "learning resources admins insert" ON storage.objects;
CREATE POLICY "learning resources admins insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'learning-resources'
    AND name LIKE 'resources/%'
    AND public.is_admin()
  );

DROP POLICY IF EXISTS "learning resources admins select" ON storage.objects;
CREATE POLICY "learning resources admins select"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'learning-resources'
    AND name LIKE 'resources/%'
    AND public.is_admin()
  );

DROP POLICY IF EXISTS "learning resources admins update" ON storage.objects;
CREATE POLICY "learning resources admins update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'learning-resources'
    AND name LIKE 'resources/%'
    AND public.is_admin()
  )
  WITH CHECK (
    bucket_id = 'learning-resources'
    AND name LIKE 'resources/%'
    AND public.is_admin()
  );

DROP POLICY IF EXISTS "learning resources admins delete" ON storage.objects;
CREATE POLICY "learning resources admins delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'learning-resources'
    AND name LIKE 'resources/%'
    AND public.is_admin()
  );

COMMIT;

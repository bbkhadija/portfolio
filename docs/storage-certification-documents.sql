-- Dedicated private bucket for certification documents.
-- Public reads are intentionally not granted; published documents are served by the
-- certification-document Edge Function after it checks certifications.published.
BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.is_admin()') IS NULL THEN
    RAISE EXCEPTION 'Storage setup requires public.is_admin().';
  END IF;
  IF pg_get_function_result('public.is_admin()'::regprocedure) <> 'boolean' THEN
    RAISE EXCEPTION 'Storage setup requires public.is_admin() returning boolean.';
  END IF;
END;
$$;

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
) VALUES (
  'certification-documents',
  'certification-documents',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png']::text[]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "admins manage certification documents" ON storage.objects;
CREATE POLICY "admins manage certification documents"
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id = 'certification-documents'
    AND name LIKE 'certifications/%'
    AND public.is_admin()
  )
  WITH CHECK (
    bucket_id = 'certification-documents'
    AND name LIKE 'certifications/%'
    AND public.is_admin()
  );

COMMIT;

-- Additive migration for the admin-managed learning resources.
-- Run after docs/supabase-setup.sql, which defines public.is_admin()
-- and public.touch_updated_at().

BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.is_admin()') IS NULL THEN
    RAISE EXCEPTION 'Learning resources migration requires public.is_admin().';
  END IF;
  IF pg_get_function_result('public.is_admin()'::regprocedure) <> 'boolean' THEN
    RAISE EXCEPTION 'public.is_admin() must return boolean.';
  END IF;
  IF to_regprocedure('public.touch_updated_at()') IS NULL THEN
    RAISE EXCEPTION 'Learning resources migration requires public.touch_updated_at().';
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.learning_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(btrim(title)) > 0),
  description TEXT,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('file', 'link')),
  module TEXT,
  topic TEXT,
  skill TEXT,
  external_url TEXT,
  file_path TEXT,
  file_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT learning_resources_type_fields_check CHECK (
    (
      resource_type = 'file'
      AND file_path IS NOT NULL
      AND file_path ~* '^resources/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](pdf|doc|docx|ppt|pptx|xls|xlsx|csv|txt|md|zip|jpg|jpeg|png)$'
      AND external_url IS NULL
    )
    OR
    (
      resource_type = 'link'
      AND file_path IS NULL
      AND file_name IS NULL
      AND external_url IS NOT NULL
      AND external_url ~* '^https?://[^[:space:]]+$'
    )
  )
);

REVOKE ALL PRIVILEGES ON TABLE public.learning_resources FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.learning_resources TO authenticated;

ALTER TABLE public.learning_resources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admins manage learning resources" ON public.learning_resources;
CREATE POLICY "admins manage learning resources"
  ON public.learning_resources
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP TRIGGER IF EXISTS learning_resources_touch_updated_at ON public.learning_resources;
CREATE TRIGGER learning_resources_touch_updated_at
  BEFORE UPDATE ON public.learning_resources
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

COMMIT;

NOTIFY pgrst, 'reload schema';

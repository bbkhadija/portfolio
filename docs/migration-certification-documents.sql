-- Adds a private Storage path to existing certifications without changing their visibility or content.
BEGIN;

ALTER TABLE public.certifications
  ADD COLUMN IF NOT EXISTS document_path TEXT;

COMMIT;

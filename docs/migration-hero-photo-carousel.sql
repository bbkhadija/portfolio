-- Migration draft only. Do not execute until the schema change is approved.
BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS hero_photo_2_url TEXT;

GRANT SELECT (hero_photo_2_url)
  ON TABLE public.profiles
  TO anon;

COMMIT;

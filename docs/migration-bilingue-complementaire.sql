-- Champs anglais manquants pour les réalisations et le CV.
-- À exécuter après migration-realisations.sql et migration-bilingue.sql.
-- Cette migration est additive : elle ne supprime ni ne remplace aucune donnée.

BEGIN;

ALTER TABLE public.portfolio_achievements
  ADD COLUMN IF NOT EXISTS title_en TEXT,
  ADD COLUMN IF NOT EXISTS alt_en TEXT;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS cv_path_en TEXT,
  ADD COLUMN IF NOT EXISTS cv_updated_at_en TIMESTAMPTZ;

GRANT SELECT (
  job_title_en,
  tagline_en,
  short_bio_en,
  about_intro_en,
  about_journey,
  about_journey_en,
  about_vision,
  about_vision_en,
  about_motivation,
  about_motivation_en,
  about_values,
  about_values_en,
  about_goals,
  about_goals_en,
  about_photo_url
) ON TABLE public.profiles TO anon;

COMMIT;

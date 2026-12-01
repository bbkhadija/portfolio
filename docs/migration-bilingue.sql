-- Migration additive pour les traductions anglaises du portfolio.
-- Toutes les colonnes sont facultatives et les contenus français restent inchangés.

BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS job_title_en TEXT,
  ADD COLUMN IF NOT EXISTS tagline_en TEXT,
  ADD COLUMN IF NOT EXISTS short_bio_en TEXT,
  ADD COLUMN IF NOT EXISTS about_intro_en TEXT,
  ADD COLUMN IF NOT EXISTS about_journey_en TEXT,
  ADD COLUMN IF NOT EXISTS about_vision_en TEXT,
  ADD COLUMN IF NOT EXISTS about_motivation_en TEXT,
  ADD COLUMN IF NOT EXISTS about_values_en TEXT,
  ADD COLUMN IF NOT EXISTS about_goals_en TEXT,
  ADD COLUMN IF NOT EXISTS location_en TEXT;

ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS site_title_en TEXT,
  ADD COLUMN IF NOT EXISTS seo_description_en TEXT,
  ADD COLUMN IF NOT EXISTS seo_keywords_en TEXT,
  ADD COLUMN IF NOT EXISTS contact_intro_en TEXT;

ALTER TABLE public.skills
  ADD COLUMN IF NOT EXISTS name_en TEXT,
  ADD COLUMN IF NOT EXISTS category_en TEXT,
  ADD COLUMN IF NOT EXISTS description_en TEXT;

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS title_en TEXT,
  ADD COLUMN IF NOT EXISTS category_en TEXT,
  ADD COLUMN IF NOT EXISTS short_description_en TEXT,
  ADD COLUMN IF NOT EXISTS period_en TEXT,
  ADD COLUMN IF NOT EXISTS presentation_en TEXT,
  ADD COLUMN IF NOT EXISTS context_en TEXT,
  ADD COLUMN IF NOT EXISTS problem_en TEXT,
  ADD COLUMN IF NOT EXISTS objectives_en TEXT,
  ADD COLUMN IF NOT EXISTS role_en TEXT,
  ADD COLUMN IF NOT EXISTS approach_en TEXT,
  ADD COLUMN IF NOT EXISTS tools_en TEXT,
  ADD COLUMN IF NOT EXISTS achievements_en TEXT,
  ADD COLUMN IF NOT EXISTS results_en TEXT;

ALTER TABLE public.project_images
  ADD COLUMN IF NOT EXISTS alt_en TEXT;

ALTER TABLE public.educations
  ADD COLUMN IF NOT EXISTS title_en TEXT,
  ADD COLUMN IF NOT EXISTS institution_en TEXT,
  ADD COLUMN IF NOT EXISTS period_en TEXT,
  ADD COLUMN IF NOT EXISTS description_en TEXT;

ALTER TABLE public.certifications
  ADD COLUMN IF NOT EXISTS title_en TEXT,
  ADD COLUMN IF NOT EXISTS issuer_en TEXT,
  ADD COLUMN IF NOT EXISTS date_label_en TEXT,
  ADD COLUMN IF NOT EXISTS description_en TEXT;

ALTER TABLE public.experiences
  ADD COLUMN IF NOT EXISTS title_en TEXT,
  ADD COLUMN IF NOT EXISTS organization_en TEXT,
  ADD COLUMN IF NOT EXISTS period_en TEXT,
  ADD COLUMN IF NOT EXISTS description_en TEXT;

ALTER TABLE public.social_links
  ADD COLUMN IF NOT EXISTS label_en TEXT;

COMMIT;

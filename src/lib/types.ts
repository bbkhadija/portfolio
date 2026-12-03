export const PROFESSIONAL_STATUSES = ["employed", "internship", "available", "freelance"] as const;
export type ProfessionalStatus = (typeof PROFESSIONAL_STATUSES)[number];

export type Profile = {
  id: number;
  full_name: string;
  job_title: string;
  job_title_en?: string | null;
  professional_status: ProfessionalStatus | null;
  professional_status_visible: boolean;
  tagline: string | null;
  tagline_en?: string | null;
  short_bio: string | null;
  short_bio_en?: string | null;
  about_intro: string | null;
  about_intro_en?: string | null;
  about_journey: string | null;
  about_journey_en?: string | null;
  about_vision: string | null;
  about_vision_en?: string | null;
  about_motivation: string | null;
  about_motivation_en?: string | null;
  about_values: string | null;
  about_values_en?: string | null;
  about_goals: string | null;
  about_goals_en?: string | null;
  photo_url: string | null;
  hero_photo_2_url: string | null;
  about_photo_url: string | null;
  logo_url: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  location_en?: string | null;
  cv_url: string | null;
  cv_path: string | null;
  cv_path_en?: string | null;
  cv_visible: boolean;
  cv_updated_at: string | null;
  cv_updated_at_en?: string | null;
};

export type PublicProfile = Pick<
  Profile,
  | "id"
  | "full_name"
  | "job_title"
  | "job_title_en"
  | "professional_status"
  | "professional_status_visible"
  | "tagline"
  | "tagline_en"
  | "short_bio"
  | "short_bio_en"
  | "about_intro"
  | "about_intro_en"
  | "about_journey"
  | "about_journey_en"
  | "about_vision"
  | "about_vision_en"
  | "about_motivation"
  | "about_motivation_en"
  | "about_values"
  | "about_values_en"
  | "about_goals"
  | "about_goals_en"
  | "photo_url"
  | "hero_photo_2_url"
  | "about_photo_url"
  | "email"
  | "cv_visible"
>;

export type SiteSettings = {
  id: number;
  site_title: string;
  seo_description: string | null;
  seo_description_en?: string | null;
  seo_keywords: string | null;
  seo_keywords_en?: string | null;
  og_image_url: string | null;
  show_phone: boolean;
  show_cv_button: boolean;
  maintenance_enabled: boolean;
  maintenance_message: string | null;
  maintenance_message_en: string | null;
  contact_intro: string | null;
  contact_intro_en?: string | null;
  site_title_en?: string | null;
};

export type Skill = {
  id: string;
  name: string;
  name_en?: string | null;
  category: string;
  category_en?: string | null;
  description: string | null;
  description_en?: string | null;
  sort_order: number;
  published: boolean;
};

export const TOOLS_CATEGORY = "Outils";

export function isToolCategory(category: string): boolean {
  const normalized = category.trim().toLowerCase();
  return normalized === TOOLS_CATEGORY.toLowerCase() || normalized === "tools";
}

export type ProjectType = "academique" | "personnel" | "collectif" | "professionnel";

export type Project = {
  id: string;
  slug: string;
  title: string;
  title_en?: string | null;
  category: string;
  category_en?: string | null;
  project_type: ProjectType;
  short_description: string | null;
  short_description_en?: string | null;
  period: string | null;
  period_en?: string | null;
  cover_url: string | null;
  presentation: string | null;
  presentation_en?: string | null;
  context: string | null;
  context_en?: string | null;
  problem: string | null;
  problem_en?: string | null;
  objectives: string | null;
  objectives_en?: string | null;
  role: string | null;
  role_en?: string | null;
  approach: string | null;
  approach_en?: string | null;
  tools: string | null;
  tools_en?: string | null;
  achievements: string | null;
  achievements_en?: string | null;
  results: string | null;
  results_en?: string | null;
  external_url: string | null;
  sort_order: number;
  published: boolean;
};

export type ProjectDraftCoverSource = "none" | "url" | "private";
export type ProjectDraftImageSource = "published" | "private" | "external";

export type ProjectDraft = {
  id: string;
  project_id: string | null;
  slug: string;
  title: string;
  title_en: string | null;
  category: string;
  category_en: string | null;
  project_type: ProjectType;
  short_description: string | null;
  short_description_en: string | null;
  period: string | null;
  period_en: string | null;
  cover_source: ProjectDraftCoverSource;
  cover_url: string | null;
  cover_private_path: string | null;
  presentation: string | null;
  presentation_en: string | null;
  context: string | null;
  context_en: string | null;
  problem: string | null;
  problem_en: string | null;
  objectives: string | null;
  objectives_en: string | null;
  role: string | null;
  role_en: string | null;
  approach: string | null;
  approach_en: string | null;
  tools: string | null;
  tools_en: string | null;
  achievements: string | null;
  achievements_en: string | null;
  results: string | null;
  results_en: string | null;
  external_url: string | null;
  sort_order: number;
  base_updated_at: string | null;
  base_project_snapshot: Record<string, unknown> | null;
  base_gallery_snapshot: unknown[] | null;
  draft_version: number;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ProjectDraftContent = Pick<
  ProjectDraft,
  | "slug"
  | "title"
  | "title_en"
  | "category"
  | "category_en"
  | "project_type"
  | "short_description"
  | "short_description_en"
  | "period"
  | "period_en"
  | "cover_source"
  | "cover_url"
  | "cover_private_path"
  | "presentation"
  | "presentation_en"
  | "context"
  | "context_en"
  | "problem"
  | "problem_en"
  | "objectives"
  | "objectives_en"
  | "role"
  | "role_en"
  | "approach"
  | "approach_en"
  | "tools"
  | "tools_en"
  | "achievements"
  | "achievements_en"
  | "results"
  | "results_en"
  | "external_url"
  | "sort_order"
>;

export type ProjectDraftImage = {
  id: string;
  draft_id: string;
  source_kind: ProjectDraftImageSource;
  published_image_id: string | null;
  private_path: string | null;
  external_url: string | null;
  alt: string | null;
  alt_en: string | null;
  sort_order: number;
};

export type ProjectDraftImageInsert = Omit<ProjectDraftImage, "id">;

export type ProjectDraftPublicationReceipt = {
  request_id: string;
  draft_id: string;
  draft_version: number;
  project_id: string;
  project_slug: string;
  published_by: string | null;
  published_at: string;
};

export type AchievementCategory = "Affiche" | "Logo";

export type PortfolioAchievement = {
  id: string;
  title: string;
  title_en?: string | null;
  category: AchievementCategory;
  image_url: string;
  storage_path: string | null;
  alt: string | null;
  alt_en?: string | null;
  sort_order: number;
  published: boolean;
};

export type ProjectImage = {
  id: string;
  project_id: string;
  url: string;
  path: string | null;
  alt: string | null;
  alt_en?: string | null;
  sort_order: number;
  is_visible: boolean;
};

export type Education = {
  id: string;
  title: string;
  title_en?: string | null;
  institution: string | null;
  institution_en?: string | null;
  period: string | null;
  period_en?: string | null;
  description: string | null;
  description_en?: string | null;
  sort_order: number;
  published: boolean;
};
export type Certification = {
  id: string;
  title: string;
  title_en?: string | null;
  issuer: string | null;
  issuer_en?: string | null;
  date_label: string | null;
  date_label_en?: string | null;
  url: string | null;
  description: string | null;
  description_en?: string | null;
  document_path?: string | null;
  sort_order: number;
  published: boolean;
};
export type LearningResourceType = "file" | "link";
export type LearningResource = {
  id: string;
  title: string;
  description: string | null;
  resource_type: LearningResourceType;
  module: string | null;
  topic: string | null;
  skill: string | null;
  external_url: string | null;
  file_path: string | null;
  file_name: string | null;
  created_at: string;
  updated_at: string;
};
export type ExperienceKind = "experience" | "stage" | "freelance" | "academique" | "responsabilite";
export type Experience = {
  id: string;
  title: string;
  title_en?: string | null;
  organization: string | null;
  organization_en?: string | null;
  kind: ExperienceKind;
  period: string | null;
  period_en?: string | null;
  description: string | null;
  description_en?: string | null;
  sort_order: number;
  published: boolean;
};
export type SocialLink = {
  id: string;
  label: string;
  label_en?: string | null;
  url: string;
  sort_order: number;
  published: boolean;
};
export type ContactMessage = {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  is_read: boolean;
  created_at: string;
};

export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  academique: "Académique",
  personnel: "Personnel",
  collectif: "Collectif",
  professionnel: "Professionnel",
};

export const EXPERIENCE_KIND_LABELS: Record<ExperienceKind, string> = {
  experience: "Expérience professionnelle",
  stage: "Stage",
  freelance: "Mission freelance",
  academique: "Projet académique",
  responsabilite: "Responsabilité & activité",
};

export const SKILL_GROUPS = [
  {
    category: "Stratégie et communication digitale",
    skills: [
      "Stratégie digitale",
      "Communication digitale",
      "Élaboration de stratégie de communication",
      "Community management",
      "Gestion des réseaux sociaux",
      "Élaboration de ligne éditoriale",
      "Création de contenu",
      "Planification de publications",
    ],
  },
  {
    category: "Design graphique et identité visuelle",
    skills: [
      "Design graphique",
      "Branding et identité visuelle",
      "Création de logos",
      "Création de supports de communication",
      "Mise en page et composition graphique",
    ],
  },
  {
    category: "Audiovisuel et création multimédia",
    skills: ["Montage vidéo", "Réalisation de contenus audiovisuels"],
  },
  {
    category: "Gestion et organisation de projets",
    skills: [
      "Gestion de projets digitaux",
      "Planification et coordination de projets",
      "Organisation et suivi des tâches",
      "Travail collaboratif",
    ],
  },
  {
    category: "Informatique et développement web",
    skills: [
      "Développement web",
      "Intégration web",
      "Notions de conception et gestion de bases de données",
    ],
  },
] as const;

export const SKILL_CATEGORIES = SKILL_GROUPS.map((group) => group.category);

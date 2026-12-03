// Starting content shown only while Supabase is not connected.
import { PORTFOLIO_TOOL_NAMES } from "./tools";
import {
  SKILL_GROUPS,
  TOOLS_CATEGORY,
  type Certification,
  type Education,
  type PortfolioAchievement,
  type Profile,
  type Project,
  type SiteSettings,
  type Skill,
} from "./types";

export const fallbackProfile: Profile = {
  id: 1,
  full_name: "Kadidiatou Souaré",
  job_title: "Référente Digitale",
  job_title_en: "Digital Project Coordinator",
  professional_status: null,
  professional_status_visible: false,
  tagline: null,
  tagline_en:
    "Creative and versatile, I explore the many ways digital media can bring ideas to life.",
  short_bio: null,
  short_bio_en:
    "I am a junior digital project coordinator developing my skills in strategy, communication and content creation.",
  about_intro: null,
  about_journey: null,
  about_vision: null,
  about_motivation: null,
  about_values: null,
  about_goals: null,
  photo_url: null,
  hero_photo_2_url: null,
  about_photo_url: null,
  logo_url: null,
  email: null,
  phone: null,
  location: null,
  cv_url: null,
  cv_path: null,
  cv_visible: true,
  cv_updated_at: null,
};

export const fallbackSettings: SiteSettings = {
  id: 1,
  site_title: "Kadidiatou Souaré — Référente Digitale",
  site_title_en: "Kadidiatou Souaré — Digital Project Coordinator",
  seo_description: null,
  seo_description_en:
    "Explore Kadidiatou Souaré's portfolio: digital strategy, communication, design and content creation.",
  seo_keywords: null,
  seo_keywords_en: null,
  og_image_url: null,
  show_phone: false,
  show_cv_button: true,
  maintenance_enabled: false,
  maintenance_message: "Le site est en cours de maintenance. Merci de revenir bientôt.",
  maintenance_message_en: "The site is currently undergoing maintenance. Please check back soon.",
  contact_intro: null,
  contact_intro_en: null,
};

const skill = (id: string, name: string, category: string, sort_order: number): Skill => ({
  id,
  name,
  category,
  description: null,
  sort_order,
  published: true,
});
export const fallbackSkills: Skill[] = SKILL_GROUPS.flatMap((group, groupIndex) =>
  group.skills.map((name, skillIndex) =>
    skill(`${groupIndex + 1}-${skillIndex + 1}`, name, group.category, skillIndex + 1),
  ),
);
export const fallbackTools: Skill[] = PORTFOLIO_TOOL_NAMES.map((name, index) =>
  skill(`tool-${index + 1}`, name, TOOLS_CATEGORY, index + 1),
);
export const fallbackPortfolioSkills: Skill[] = [...fallbackSkills, ...fallbackTools];

const project = (
  slug: string,
  title: string,
  category: string,
  project_type: Project["project_type"],
  role: string,
  short_description: string,
  cover_url: string,
  sort_order: number,
): Project => ({
  id: slug,
  slug,
  title,
  category,
  project_type,
  short_description,
  period: null,
  cover_url,
  presentation: null,
  context: null,
  problem: null,
  objectives: null,
  role,
  approach: null,
  tools: null,
  achievements: null,
  results: null,
  external_url: null,
  sort_order,
  published: true,
});
export const fallbackProjects: Project[] = [
  project(
    "joj-dakar-2026",
    "JOJ Dakar 2026",
    "Identité visuelle",
    "academique",
    "Designer graphique",
    "Création de l'identité visuelle des Jeux Olympiques de la Jeunesse Dakar 2026. Réalisation du logo, de la mascotte, de la charte graphique, du Brand Guidelines Sheet et de différents supports de communication : affiches, publications pour les réseaux sociaux, brochures et kakémonos.",
    "/images/logo_%20joj.jpg",
    1,
  ),
  project(
    "tok-tok",
    "Tok Tok",
    "Identité visuelle",
    "academique",
    "Designer graphique junior",
    "Création de l'identité visuelle de Tok Tok, une solution numérique destinée aux restaurants pour faciliter la commande et le paiement. Travail sur le logo, les couleurs, les typographies et les supports de communication.",
    "/images/Img_logotoktok.png",
    2,
  ),
  project(
    "m-english-academy",
    "M English Academy",
    "Identité visuelle",
    "professionnel",
    "Designer graphique",
    "Conception de l'identité visuelle de M English Academy, une académie virtuelle d'apprentissage de l'anglais. Réalisation du logo et du Brand Guidelines Sheet.",
    "/images/Img_logoMEnglish.png",
    3,
  ),
  project(
    "welcome-tech-deal",
    "Welcome : Identité visuelle TECH DEAL",
    "Welcome",
    "collectif",
    "Chargée de communication digitale",
    "Participation au projet Welcome, réalisé en équipe. Le groupe TECH DEAL a développé sa propre identité visuelle avec un logo et un Brand Guidelines Sheet. Mon rôle était axé sur la communication digitale.",
    "/images/Img_tekdeal.jpeg",
    4,
  ),
  project(
    "welcome-gameflow",
    "Welcome : Gameflow",
    "Welcome",
    "collectif",
    "Chargée de communication digitale",
    "Participation au projet Gameflow, une solution numérique développée dans le cadre des JOJ Dakar 2026. La plateforme permet de consulter les informations sur les disciplines sportives, de comprendre les trajets et de poser des questions à un assistant intelligent. J'ai participé à la communication digitale du projet.",
    "/images/Img_gameflow.jpeg",
    5,
  ),
  project(
    "waslia",
    "Waslia",
    "Communication digitale",
    "collectif",
    "Community Manager",
    "Participation à la création d'une agence de communication avec mon équipe. Le projet portait sur la stratégie de communication digitale, la définition d'une ligne éditoriale et la gestion de la présence sur les réseaux sociaux.",
    "/images/Img_waslia.jpeg",
    6,
  ),
  project(
    "clip-setane",
    "Clip « Setane » — Amadeus Boulma",
    "Montage audiovisuel",
    "collectif",
    "Chargée de production et cheffe de projet",
    "Participation à la production d'un clip audiovisuel. J'étais chargée de l'organisation et de la coordination du projet, du suivi des différentes étapes de production et de la gestion des tâches de l'équipe.",
    "/images/Img_clip.jpeg",
    7,
  ),
];

const fallbackPosters: PortfolioAchievement[] = Array.from({ length: 9 }, (_, index) => {
  const number = index + 1;
  const file = `imgAffiche${number}.jpg`;
  return {
    id: `poster-${number}`,
    title: `Affiche ${number}`,
    category: "Affiche",
    image_url: `/images/affiche/${file}`,
    storage_path: null,
    alt: `Reproduction d'affiche ${number}`,
    sort_order: number,
    published: true,
  };
});

const FALLBACK_LOGO_FILES = [
  "imglogo1.png",
  "imglogo2.png",
  "Iimglogo3.png",
  "imglogo4.png",
  "imglogo5.png",
  "imglogo6.png",
];

const fallbackLogos: PortfolioAchievement[] = FALLBACK_LOGO_FILES.map((file, index) => {
  const number = index + 1;
  return {
    id: `logo-${number}`,
    title: `Logo ${number}`,
    category: "Logo",
    image_url: `/images/logo/${file}`,
    storage_path: null,
    alt: `Reproduction de logo ${number}`,
    sort_order: number,
    published: true,
  };
});

export const fallbackAchievements: PortfolioAchievement[] = [...fallbackPosters, ...fallbackLogos];

export const fallbackEducations: Education[] = [
  {
    id: "e1",
    title: "DUT en développement web et mobile",
    institution: null,
    period: null,
    description: null,
    sort_order: 1,
    published: true,
  },
  {
    id: "e2",
    title: "Licence 3 en génie informatique",
    institution: null,
    period: null,
    description: null,
    sort_order: 2,
    published: true,
  },
  {
    id: "e3",
    title: "Formation en Référent Digital — Orange Digital Center",
    institution: null,
    period: null,
    description: null,
    sort_order: 3,
    published: true,
  },
];
export const fallbackCertifications: Certification[] = [
  {
    id: "c1",
    title: "Certificat de formation en Référent Digital — Orange Digital Center",
    issuer: null,
    date_label: null,
    url: null,
    description: null,
    sort_order: 1,
    published: true,
  },
  {
    id: "c2",
    title: "Formation et certification — Sonatel Académie",
    issuer: null,
    date_label: null,
    url: null,
    description: null,
    sort_order: 2,
    published: true,
  },
  {
    id: "c3",
    title: "Certifications en marketing digital et informatique",
    issuer: null,
    date_label: null,
    url: null,
    description: null,
    sort_order: 3,
    published: true,
  },
];

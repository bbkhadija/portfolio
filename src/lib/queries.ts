import { queryOptions } from "@tanstack/react-query";
import { getSupabase } from "./supabase";
import * as fb from "./fallback";
import type {
  Certification,
  Education,
  Experience,
  PortfolioAchievement,
  PublicProfile,
  Project,
  ProjectImage,
  SiteSettings,
  Skill,
  SocialLink,
} from "./types";

async function list<T>(table: string, fallback: T[]): Promise<T[]> {
  const sb = getSupabase();
  if (!sb) return fallback;
  const { data, error } = await sb.from(table).select("*").order("sort_order", { ascending: true });
  if (error) {
    console.error(`[${table}]`, error.message);
    return [];
  }
  return (data ?? []) as T[];
}

async function single<T>(table: string, fallback: T): Promise<T> {
  const sb = getSupabase();
  if (!sb) return fallback;
  const { data, error } = await sb.from(table).select("*").eq("id", 1).maybeSingle();
  if (error) console.error(`[${table}]`, error.message);
  return (data as T | null) ?? fallback;
}

const PUBLIC_PROFILE_COLUMNS =
  "id,full_name,job_title,job_title_en,tagline,tagline_en,short_bio,short_bio_en,about_intro,about_intro_en,about_journey,about_journey_en,about_vision,about_vision_en,about_motivation,about_motivation_en,about_values,about_values_en,about_goals,about_goals_en,photo_url,about_photo_url,email,cv_visible";
const LEGACY_PUBLIC_PROFILE_COLUMNS =
  "id,full_name,job_title,tagline,short_bio,about_intro,photo_url,email,cv_visible";

const fallbackPublicProfile: PublicProfile = {
  id: fb.fallbackProfile.id,
  full_name: fb.fallbackProfile.full_name,
  job_title: fb.fallbackProfile.job_title,
  job_title_en: fb.fallbackProfile.job_title_en ?? null,
  tagline: fb.fallbackProfile.tagline,
  tagline_en: fb.fallbackProfile.tagline_en ?? null,
  short_bio: fb.fallbackProfile.short_bio,
  short_bio_en: fb.fallbackProfile.short_bio_en ?? null,
  about_intro_en: fb.fallbackProfile.about_intro_en ?? null,
  about_journey: fb.fallbackProfile.about_journey,
  about_vision: fb.fallbackProfile.about_vision,
  about_motivation: fb.fallbackProfile.about_motivation,
  about_values: fb.fallbackProfile.about_values,
  about_goals: fb.fallbackProfile.about_goals,
  about_intro: fb.fallbackProfile.about_intro,
  photo_url: fb.fallbackProfile.photo_url,
  about_photo_url: fb.fallbackProfile.about_photo_url,
  email: fb.fallbackProfile.email,
  cv_visible: fb.fallbackProfile.cv_visible,
};

async function publicProfile(): Promise<PublicProfile> {
  const sb = getSupabase();
  if (!sb) return fallbackPublicProfile;
  const { data, error } = await sb
    .from("profiles")
    .select(PUBLIC_PROFILE_COLUMNS)
    .eq("id", 1)
    .maybeSingle();
  if (error) {
    console.warn("[profiles] Extended public columns unavailable; trying the legacy public profile.", error.message);
    const legacy = await sb
      .from("profiles")
      .select(LEGACY_PUBLIC_PROFILE_COLUMNS)
      .eq("id", 1)
      .maybeSingle();
    if (legacy.error) {
      console.error("[profiles]", legacy.error.message);
      return fallbackPublicProfile;
    }
    return { ...fallbackPublicProfile, ...(legacy.data ?? {}) } as PublicProfile;
  }
  return data ? ({ ...fallbackPublicProfile, ...data } as PublicProfile) : fallbackPublicProfile;
}

export const profileQuery = queryOptions({ queryKey: ["profile"], queryFn: publicProfile });
export const profileLogoQuery = queryOptions({
  queryKey: ["profile-logo"],
  queryFn: async (): Promise<string | null> => {
    const sb = getSupabase();
    if (!sb) return null;
    const { data, error } = await sb
      .from("profiles")
      .select("logo_url")
      .eq("id", 1)
      .maybeSingle();
    if (error) {
      console.error("[profiles.logo_url]", error.message);
      return null;
    }
    return data?.logo_url ?? null;
  },
});
export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  queryFn: () => single<SiteSettings>("site_settings", fb.fallbackSettings),
});
export const contactPhoneQuery = queryOptions({
  queryKey: ["contact-phone"],
  queryFn: async () => {
    const sb = getSupabase();
    if (!sb) throw new Error("Supabase n'est pas configuré.");
    const { data, error } = await sb.functions.invoke<{ phone: string | null }>("contact-phone");
    if (error) throw new Error("Le numéro de téléphone est momentanément indisponible.");
    const phone = data?.phone?.trim();
    if (!phone) throw new Error("La fonction de contact n'a renvoyé aucun numéro.");
    return phone;
  },
});
export const skillsQuery = queryOptions({
  queryKey: ["skills"],
  queryFn: () => list<Skill>("skills", fb.fallbackPortfolioSkills),
});
export const projectsQuery = queryOptions({
  queryKey: ["projects"],
  queryFn: () => list<Project>("projects", fb.fallbackProjects),
});
export const achievementsQuery = queryOptions({
  queryKey: ["portfolio_achievements"],
  queryFn: async (): Promise<PortfolioAchievement[]> => {
    const sb = getSupabase();
    if (!sb) return fb.fallbackAchievements;
    const { data, error } = await sb
      .from("portfolio_achievements")
      .select("*")
      .eq("published", true)
      .order("category", { ascending: true })
      .order("sort_order", { ascending: true });
    if (error) {
      console.error("[portfolio_achievements]", error.message);
      return [];
    }
    return (data ?? []) as PortfolioAchievement[];
  },
});
export const educationsQuery = queryOptions({
  queryKey: ["educations"],
  queryFn: () => list<Education>("educations", fb.fallbackEducations),
});
export const certificationsQuery = queryOptions({
  queryKey: ["certifications"],
  queryFn: () => list<Certification>("certifications", fb.fallbackCertifications),
});
export const experiencesQuery = queryOptions({
  queryKey: ["experiences"],
  queryFn: () => list<Experience>("experiences", []),
});
export const socialQuery = queryOptions({
  queryKey: ["social_links"],
  queryFn: async () => {
    const sb = getSupabase();
    if (!sb) return [];
    const { data, error } = await sb
      .from("social_links")
      .select("*")
      .eq("published", true)
      .order("sort_order", { ascending: true });
    if (error) {
      console.error("[social_links]", error.message);
      return [];
    }
    return (data ?? []) as SocialLink[];
  },
});

export const projectImagesQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["project_images", projectId],
    queryFn: async (): Promise<ProjectImage[]> => {
      const sb = getSupabase();
      if (!sb) return [];
      const { data, error } = await sb
        .from("project_images")
        .select("*")
        .eq("project_id", projectId)
        .order("sort_order");
      if (error) return [];
      return (data ?? []) as ProjectImage[];
    },
  });

export function groupBy<T, K extends string>(items: T[], key: (i: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const i of items) {
    const k = key(i);
    m.set(k, [...(m.get(k) ?? []), i]);
  }
  return m;
}

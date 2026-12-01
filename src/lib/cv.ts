import { requireSupabase } from "./supabase";
import type { Language } from "./i18n";

export type CvSignedUrl = { url: string; expiresIn: number };

function isCvSignedUrl(value: unknown): value is CvSignedUrl {
  if (typeof value !== "object" || value === null) return false;
  const response = value as Record<string, unknown>;
  return typeof response["url"] === "string" && typeof response["expiresIn"] === "number";
}

export async function requestCvSignedUrl(language: Language = "fr"): Promise<CvSignedUrl> {
  const { data, error } = await requireSupabase().functions.invoke("cv-signed-url", {
    body: { language },
  });
  if (error) throw new Error(error.message);
  if (!isCvSignedUrl(data)) throw new Error("La réponse du service CV est invalide.");
  return data;
}

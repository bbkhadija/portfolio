import type { SocialLink } from "./types";

export function isLinkedInLabel(label: string): boolean {
  return label.toLowerCase().includes("linkedin");
}

export function getLinkedInLink(links: SocialLink[]): SocialLink | null {
  return links.find((link) => isLinkedInLabel(link.label)) ?? null;
}

export type SocialPlatform = "instagram" | "facebook" | "tiktok" | "linkedin" | "other";

export function getSocialPlatform(url: string): SocialPlatform {
  let hostname: string;
  try {
    hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "other";
  }

  if (hostname === "instagram.com" || hostname.endsWith(".instagram.com")) return "instagram";
  if (
    hostname === "facebook.com" ||
    hostname.endsWith(".facebook.com") ||
    hostname === "fb.com" ||
    hostname.endsWith(".fb.com") ||
    hostname === "fb.me"
  ) {
    return "facebook";
  }
  if (hostname === "tiktok.com" || hostname.endsWith(".tiktok.com")) return "tiktok";
  if (hostname === "linkedin.com" || hostname.endsWith(".linkedin.com")) return "linkedin";
  return "other";
}

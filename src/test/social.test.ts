import { describe, expect, it } from "vitest";
import { getLinkedInLink, getSocialPlatform, isLinkedInLabel } from "@/lib/social";
import type { SocialLink } from "@/lib/types";

const links: SocialLink[] = [
  {
    id: "github",
    label: "GitHub",
    url: "https://github.com/example",
    sort_order: 1,
    published: true,
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    url: "https://www.linkedin.com/in/example",
    sort_order: 2,
    published: true,
  },
];

describe("liens sociaux de contact", () => {
  it("retrouve le lien LinkedIn sans tenir compte de la casse", () => {
    expect(getLinkedInLink(links)?.url).toBe("https://www.linkedin.com/in/example");
    expect(isLinkedInLabel("linkedin professionnel")).toBe(true);
  });

  it("ne classe pas les autres réseaux comme LinkedIn", () => {
    expect(isLinkedInLabel("GitHub")).toBe(false);
    expect(getLinkedInLink(links.filter((link) => link.label === "GitHub"))).toBeNull();
  });

  it("reconnaît les plateformes prises en charge à partir du domaine de l'URL", () => {
    expect(getSocialPlatform("https://www.instagram.com")).toBe("instagram");
    expect(getSocialPlatform("https://facebook.com")).toBe("facebook");
    expect(getSocialPlatform("https://www.tiktok.com")).toBe("tiktok");
    expect(getSocialPlatform("https://linkedin.com/in/example")).toBe("linkedin");
    expect(getSocialPlatform("https://example.com")).toBe("other");
    expect(getSocialPlatform("not a URL")).toBe("other");
  });
});

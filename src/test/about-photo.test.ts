import { describe, expect, it } from "vitest";

import { getAboutPhotoSources } from "@/lib/profile-photo";

describe("About page photo sources", () => {
  it("uses only the local fallback when the About photo is empty", () => {
    expect(getAboutPhotoSources(null)).toEqual(["/images/Img_khadija.png"]);
    expect(getAboutPhotoSources("  ")).toEqual(["/images/Img_khadija.png"]);
  });

  it("uses the About photo before the local fallback", () => {
    expect(getAboutPhotoSources(" https://example.com/about.jpg ")).toEqual([
      "https://example.com/about.jpg",
      "/images/Img_khadija.png",
    ]);
  });
});

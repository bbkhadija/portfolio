import { beforeEach, describe, expect, it, vi } from "vitest";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock("@/lib/supabase", () => ({
  requireSupabase: () => ({ functions: { invoke } }),
}));

import { requestCvSignedUrl } from "@/lib/cv";

describe("CV signed URL request", () => {
  beforeEach(() => invoke.mockReset());

  it("requests a URL without sending a storage path", async () => {
    invoke.mockResolvedValue({
      data: { url: "https://example.com/signed-cv", expiresIn: 300 },
      error: null,
    });

    await expect(requestCvSignedUrl()).resolves.toEqual({
      url: "https://example.com/signed-cv",
      expiresIn: 300,
    });
    expect(invoke).toHaveBeenCalledWith("cv-signed-url", { body: { language: "fr" } });
  });

  it("requests the selected English CV without exposing a storage path", async () => {
    invoke.mockResolvedValue({
      data: { url: "https://example.com/signed-cv-en", expiresIn: 300 },
      error: null,
    });

    await expect(requestCvSignedUrl("en")).resolves.toMatchObject({
      url: "https://example.com/signed-cv-en",
    });
    expect(invoke).toHaveBeenCalledWith("cv-signed-url", { body: { language: "en" } });
  });

  it("surfaces Edge Function errors", async () => {
    invoke.mockResolvedValue({ data: null, error: new Error("Function unavailable") });

    await expect(requestCvSignedUrl()).rejects.toThrow("Function unavailable");
  });

  it("rejects malformed responses", async () => {
    invoke.mockResolvedValue({ data: { url: "not-an-expiring-response" }, error: null });

    await expect(requestCvSignedUrl()).rejects.toThrow("La réponse du service CV est invalide.");
  });
});

import { describe, expect, it, vi } from "vitest";
import { createCertificationDocumentHandler } from "../../supabase/functions/certification-document/handler.ts";

const certificationId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const path = `certifications/${certificationId}.pdf`;

function request(body: unknown): Request {
  return new Request("https://example.test/functions/v1/certification-document", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("certification document endpoint", () => {
  it("creates a short-lived URL only for a published certification", async () => {
    const loadCertification = vi.fn().mockResolvedValue({
      published: true,
      document_path: path,
    });
    const createSignedUrl = vi.fn().mockResolvedValue("https://example.test/signed");
    const handler = createCertificationDocumentHandler({ loadCertification, createSignedUrl });

    const response = await handler(request({ certification_id: certificationId, download: true }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      url: "https://example.test/signed",
      expiresIn: 300,
    });
    expect(createSignedUrl).toHaveBeenCalledWith(path, 300, `attestation-${certificationId}.pdf`);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("does not sign documents for hidden or missing certifications", async () => {
    const loadCertification = vi.fn().mockResolvedValue({
      published: false,
      document_path: path,
    });
    const createSignedUrl = vi.fn();
    const handler = createCertificationDocumentHandler({ loadCertification, createSignedUrl });

    const response = await handler(request({ certification_id: certificationId }));

    expect(response.status).toBe(404);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it("rejects client-supplied paths and malformed identifiers", async () => {
    const loadCertification = vi.fn();
    const createSignedUrl = vi.fn();
    const handler = createCertificationDocumentHandler({ loadCertification, createSignedUrl });

    const pathResponse = await handler(request({ certification_id: certificationId, path }));
    const idResponse = await handler(request({ certification_id: "../private" }));

    expect(pathResponse.status).toBe(400);
    expect(idResponse.status).toBe(400);
    expect(loadCertification).not.toHaveBeenCalled();
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it("rejects a stored path outside the dedicated document namespace", async () => {
    const loadCertification = vi.fn().mockResolvedValue({
      published: true,
      document_path: "other/private.pdf",
    });
    const createSignedUrl = vi.fn();
    const handler = createCertificationDocumentHandler({ loadCertification, createSignedUrl });

    const response = await handler(request({ certification_id: certificationId }));

    expect(response.status).toBe(404);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it("returns a generic service error when signing fails", async () => {
    const handler = createCertificationDocumentHandler({
      loadCertification: vi.fn().mockResolvedValue({ published: true, document_path: path }),
      createSignedUrl: vi.fn().mockRejectedValue(new Error("internal storage detail")),
    });

    const response = await handler(request({ certification_id: certificationId }));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "Certificate service unavailable.",
    });
  });
});

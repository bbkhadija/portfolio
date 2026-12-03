import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";

const mocks = vi.hoisted(() => ({
  getSupabase: vi.fn(),
  storageFrom: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  createSignedUrl: vi.fn(),
  invoke: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  getSupabase: mocks.getSupabase,
  requireSupabase: () => ({
    storage: { from: mocks.storageFrom },
    functions: { invoke: mocks.invoke },
  }),
}));

import {
  CERTIFICATION_DOCUMENT_MAX_BYTES,
  CERTIFICATION_DOCUMENTS_BUCKET,
  createAdminCertificationDocumentUrl,
  isCertificationDocumentPath,
  requestPublicCertificationDocumentUrl,
  uploadCertificationDocument,
  validateCertificationDocument,
} from "@/lib/certification-documents";
import { certificationsQuery } from "@/lib/queries";

const certificationId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("certification document validation and storage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.storageFrom.mockReturnValue({
      upload: mocks.upload,
      remove: mocks.remove,
      createSignedUrl: mocks.createSignedUrl,
    });
    mocks.upload.mockResolvedValue({ error: null });
    mocks.remove.mockResolvedValue({ error: null });
    mocks.createSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://example.test/signed-document" },
      error: null,
    });
  });

  it.each([
    ["certificate.pdf", "application/pdf"],
    ["certificate.jpg", "image/jpeg"],
    ["certificate.jpeg", "image/jpeg"],
    ["certificate.png", "image/png"],
  ])("accepts %s", (name, type) => {
    expect(() => validateCertificationDocument(new File(["doc"], name, { type }))).not.toThrow();
  });

  it("rejects unsupported, mismatched and oversized files", () => {
    expect(() =>
      validateCertificationDocument(
        new File(["doc"], "certificate.svg", { type: "image/svg+xml" }),
      ),
    ).toThrow("Choisissez un fichier PDF, JPG, JPEG ou PNG valide.");
    expect(() =>
      validateCertificationDocument(new File(["doc"], "certificate.pdf", { type: "image/png" })),
    ).toThrow("Choisissez un fichier PDF, JPG, JPEG ou PNG valide.");
    expect(() =>
      validateCertificationDocument({
        name: "large.pdf",
        type: "application/pdf",
        size: CERTIFICATION_DOCUMENT_MAX_BYTES + 1,
      }),
    ).toThrow("Le document doit peser au maximum 10 Mo.");
  });

  it("uploads only to the private bucket with overwrite disabled", async () => {
    const path = await uploadCertificationDocument(
      new File(["doc"], "certificate.pdf", { type: "application/pdf" }),
    );

    expect(path).toMatch(/^certifications\/[0-9a-f-]{36}\.pdf$/i);
    expect(mocks.storageFrom).toHaveBeenCalledWith(CERTIFICATION_DOCUMENTS_BUCKET);
    expect(mocks.upload).toHaveBeenCalledWith(
      path,
      expect.any(File),
      expect.objectContaining({ upsert: false, contentType: "application/pdf" }),
    );
  });

  it("surfaces upload failures", async () => {
    mocks.upload.mockResolvedValue({ error: new Error("Storage unavailable") });

    await expect(
      uploadCertificationDocument(
        new File(["doc"], "certificate.pdf", { type: "application/pdf" }),
      ),
    ).rejects.toThrow("Storage unavailable");
    expect(mocks.remove).toHaveBeenCalledWith([
      expect.stringMatching(/^certifications\/[0-9a-f-]{36}\.pdf$/i),
    ]);
  });

  it("accepts only generated certification object paths", () => {
    expect(isCertificationDocumentPath(`certifications/${certificationId}.pdf`)).toBe(true);
    expect(isCertificationDocumentPath(`certifications/${certificationId}.svg`)).toBe(false);
    expect(isCertificationDocumentPath(`other/${certificationId}.pdf`)).toBe(false);
    expect(isCertificationDocumentPath(`certifications/../${certificationId}.pdf`)).toBe(false);
    expect(isCertificationDocumentPath(`certifications/${certificationId}.pdf\n`)).toBe(false);
  });

  it("creates an admin signed URL only for a valid path and certification id", async () => {
    await createAdminCertificationDocumentUrl(
      `certifications/${certificationId}.pdf`,
      certificationId,
      true,
    );

    expect(mocks.createSignedUrl).toHaveBeenCalledWith(
      `certifications/${certificationId}.pdf`,
      300,
      { download: `attestation-${certificationId}.pdf` },
    );
    await expect(
      createAdminCertificationDocumentUrl("arbitrary/file.pdf", certificationId, false),
    ).rejects.toThrow("Le chemin ou l’identifiant du document est invalide.");
  });

  it("requests a public signed URL using only the certification id", async () => {
    mocks.invoke.mockResolvedValue({
      data: { url: "https://example.test/signed-document", expiresIn: 300 },
      error: null,
    });

    await expect(requestPublicCertificationDocumentUrl(certificationId, false)).resolves.toEqual({
      url: "https://example.test/signed-document",
      expiresIn: 300,
    });
    expect(mocks.invoke).toHaveBeenCalledWith("certification-document", {
      body: { certification_id: certificationId, download: false },
    });
    await expect(requestPublicCertificationDocumentUrl("not-a-uuid", false)).rejects.toThrow(
      "L’identifiant de certification est invalide.",
    );
  });

  it("rejects a public URL response that is not temporary", async () => {
    mocks.invoke.mockResolvedValue({
      data: { url: "https://example.test/permanent", expiresIn: 3600 },
      error: null,
    });

    await expect(requestPublicCertificationDocumentUrl(certificationId, false)).rejects.toThrow(
      "La réponse du service de certification est invalide.",
    );
  });
});

describe("public certifications query", () => {
  it("filters unpublished rows even when the browser has an administrator session", async () => {
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.order.mockResolvedValue({
      data: [{ id: certificationId, title: "Visible", published: true }],
      error: null,
    });
    mocks.getSupabase.mockReturnValue({ from: vi.fn(() => query) });

    const result = await new QueryClient().fetchQuery(certificationsQuery);

    expect(query.eq).toHaveBeenCalledWith("published", true);
    expect(result).toHaveLength(1);
    expect(result[0]?.published).toBe(true);
  });
});

import { requireSupabase } from "./supabase";

export const CERTIFICATION_DOCUMENTS_BUCKET = "certification-documents";
export const CERTIFICATION_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
export const CERTIFICATION_DOCUMENT_SIGNED_URL_TTL_SECONDS = 300;

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DOCUMENT_PATH =
  /^certifications\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|jpeg|png)$/i;

export function validateCertificationDocument(file: Pick<File, "name" | "size" | "type">): void {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const expectedMime = MIME_BY_EXTENSION[extension];
  if (!expectedMime || file.type !== expectedMime) {
    throw new Error("Choisissez un fichier PDF, JPG, JPEG ou PNG valide.");
  }
  if (file.size <= 0 || file.size > CERTIFICATION_DOCUMENT_MAX_BYTES) {
    throw new Error("Le document doit peser au maximum 10 Mo.");
  }
}

export function isCertificationDocumentPath(path: string): boolean {
  return path.trim() === path && DOCUMENT_PATH.test(path) && !path.includes("\\");
}

export function isCertificationId(value: string): boolean {
  return value.length === 36 && UUID.test(value);
}

function documentPath(file: File): string {
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (!extension || !MIME_BY_EXTENSION[extension]) {
    throw new Error("L’extension du document n’est pas autorisée.");
  }
  const path = `certifications/${crypto.randomUUID()}.${extension}`;
  if (!isCertificationDocumentPath(path)) {
    throw new Error("Le chemin du document est invalide.");
  }
  return path;
}

export async function uploadCertificationDocument(file: File): Promise<string> {
  validateCertificationDocument(file);
  const path = documentPath(file);
  const bucket = requireSupabase().storage.from(CERTIFICATION_DOCUMENTS_BUCKET);
  const { error } = await bucket.upload(path, file, {
    upsert: false,
    contentType: file.type,
    cacheControl: "3600",
  });
  if (error) {
    try {
      const { error: cleanupError } = await bucket.remove([path]);
      if (cleanupError) throw cleanupError;
    } catch (cleanupError) {
      console.error(
        "Certification upload cleanup failed",
        cleanupError instanceof Error ? cleanupError.name : "UnknownError",
      );
      throw new Error(
        `Le téléversement a échoué et son nettoyage n’a pas pu être confirmé: ${error.message}`,
      );
    }
    throw new Error(error.message);
  }
  return path;
}

export async function createAdminCertificationDocumentUrl(
  path: string,
  certificationId: string,
  download: boolean,
): Promise<string> {
  if (!isCertificationDocumentPath(path) || !isCertificationId(certificationId)) {
    throw new Error("Le chemin ou l’identifiant du document est invalide.");
  }
  const extension = path.split(".").pop();
  const { data, error } = await requireSupabase()
    .storage.from(CERTIFICATION_DOCUMENTS_BUCKET)
    .createSignedUrl(path, CERTIFICATION_DOCUMENT_SIGNED_URL_TTL_SECONDS, {
      download: download ? `attestation-${certificationId}.${extension}` : false,
    });
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export type PublicCertificationDocumentUrl = {
  url: string;
  expiresIn: number;
};

function isPublicDocumentUrl(value: unknown): value is PublicCertificationDocumentUrl {
  if (typeof value !== "object" || value === null) return false;
  const response = value as Record<string, unknown>;
  if (
    typeof response["url"] !== "string" ||
    typeof response["expiresIn"] !== "number" ||
    response["expiresIn"] <= 0 ||
    response["expiresIn"] > CERTIFICATION_DOCUMENT_SIGNED_URL_TTL_SECONDS
  ) {
    return false;
  }
  try {
    const url = new URL(response["url"]);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export async function requestPublicCertificationDocumentUrl(
  certificationId: string,
  download: boolean,
): Promise<PublicCertificationDocumentUrl> {
  if (!isCertificationId(certificationId)) {
    throw new Error("L’identifiant de certification est invalide.");
  }
  const { data, error } = await requireSupabase().functions.invoke("certification-document", {
    body: { certification_id: certificationId, download },
  });
  if (error) throw new Error(error.message);
  if (!isPublicDocumentUrl(data)) {
    throw new Error("La réponse du service de certification est invalide.");
  }
  return data;
}

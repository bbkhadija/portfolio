import { requireSupabase } from "./supabase";

export const LEARNING_RESOURCES_BUCKET = "learning-resources";
export const LEARNING_RESOURCE_MAX_BYTES = 50 * 1024 * 1024;
export const LEARNING_RESOURCE_SIGNED_URL_TTL_SECONDS = 600;

const ALLOWED_EXTENSIONS = new Set([
  "pdf",
  "doc",
  "docx",
  "ppt",
  "pptx",
  "xls",
  "xlsx",
  "csv",
  "txt",
  "md",
  "zip",
  "jpg",
  "jpeg",
  "png",
]);
const RESOURCE_PATH =
  /^resources\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|doc|docx|ppt|pptx|xls|xlsx|csv|txt|md|zip|jpg|jpeg|png)$/i;

export function validateLearningResourceFile(file: Pick<File, "name" | "size">): void {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    throw new Error("Choisissez un fichier PDF, Office, texte, ZIP ou une image JPG/PNG.");
  }
  if (file.size <= 0 || file.size > LEARNING_RESOURCE_MAX_BYTES) {
    throw new Error("Le fichier doit peser au maximum 50 Mo.");
  }
}

export function isLearningResourcePath(path: string): boolean {
  return path.trim() === path && RESOURCE_PATH.test(path) && !path.includes("\\");
}

export function validateExternalResourceUrl(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
    return url.href;
  } catch {
    throw new Error("Le lien doit commencer par http:// ou https://.");
  }
}

export async function uploadLearningResourceFile(file: File): Promise<string> {
  validateLearningResourceFile(file);
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (!extension || !ALLOWED_EXTENSIONS.has(extension)) {
    throw new Error("L’extension du fichier n’est pas autorisée.");
  }
  const path = `resources/${crypto.randomUUID()}.${extension}`;
  if (!isLearningResourcePath(path)) {
    throw new Error("Le chemin du fichier est invalide.");
  }

  const { error } = await requireSupabase()
    .storage.from(LEARNING_RESOURCES_BUCKET)
    .upload(path, file, {
      upsert: false,
      contentType: file.type || "application/octet-stream",
      cacheControl: "3600",
    });
  if (error) throw new Error(error.message);
  return path;
}

export async function createLearningResourceSignedUrl(
  path: string,
  downloadName?: string | null,
): Promise<string> {
  if (!isLearningResourcePath(path)) {
    throw new Error("Le chemin du fichier est invalide.");
  }
  const safeDownloadName =
    downloadName && downloadName.length <= 255 && !/[\\/]/.test(downloadName)
      ? downloadName
      : undefined;
  const { data, error } = await requireSupabase()
    .storage.from(LEARNING_RESOURCES_BUCKET)
    .createSignedUrl(path, LEARNING_RESOURCE_SIGNED_URL_TTL_SECONDS, {
      download: safeDownloadName ?? false,
    });
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export async function removeLearningResourceFile(path: string | null | undefined): Promise<void> {
  if (!path) return;
  if (!isLearningResourcePath(path)) {
    throw new Error("Le chemin du fichier à supprimer est invalide.");
  }
  const { error } = await requireSupabase().storage.from(LEARNING_RESOURCES_BUCKET).remove([path]);
  if (error) throw new Error(error.message);
}

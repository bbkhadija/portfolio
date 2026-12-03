import { requireSupabase } from "./supabase";

export const IMAGES_BUCKET = "portfolio-images";
export const CV_BUCKET = "cv";
export const PROJECT_DRAFT_ASSETS_BUCKET = "project-draft-assets";
export const PROJECT_DRAFT_PREVIEW_TTL_SECONDS = 600;
export const PROJECT_DRAFT_PREVIEW_RENEWAL_MARGIN_MS = 60_000;

export type ProjectDraftAssetPreview = {
  url: string;
  expiresAt: number;
};

export type ProjectDraftAssetUploadPath = {
  path: string;
  userId: string;
};

const PROJECT_DRAFT_PREVIEW_CACHE_LIMIT = 100;
const projectDraftPreviewCache = new Map<string, ProjectDraftAssetPreview>();
const projectDraftPreviewRequests = new Map<string, Promise<ProjectDraftAssetPreview>>();

function validateProjectDraftImage(file: File): void {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choisissez un fichier image.");
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error("Image trop lourde (8 Mo maximum).");
  }
}

async function authenticatedUserId(): Promise<string> {
  const { data, error } = await requireSupabase().auth.getUser();
  if (error) throw new Error(error.message);
  if (!data.user) throw new Error("Connectez-vous pour téléverser une image.");
  return data.user.id;
}

function storagePath(file: File, folder: string): string {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
  return `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
}

export function isValidProjectDraftAssetPath(
  path: string,
  userId: string,
  draftId: string,
): boolean {
  const segments = path.split("/");
  return (
    path.length <= 1024 &&
    path === path.trim() &&
    segments.length === 3 &&
    segments.every((segment) => segment.length > 0) &&
    !path.includes("\\") &&
    segments[0] === userId &&
    segments[1] === draftId &&
    segments[2] !== "." &&
    segments[2] !== ".."
  );
}

function projectDraftStoragePath(file: File, userId: string, draftId: string): string {
  const filenameParts = file.name.split(".");
  const rawExtension = filenameParts.length > 1 ? filenameParts.pop()?.toLowerCase() : "";
  const extension = rawExtension && /^[a-z0-9]{1,10}$/.test(rawExtension) ? rawExtension : "bin";
  const path = `${userId}/${draftId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  if (!isValidProjectDraftAssetPath(path, userId, draftId)) {
    throw new Error("Le chemin de l’image de brouillon est invalide.");
  }
  return path;
}

export async function uploadFile(
  bucket: string,
  file: File,
  folder: string,
): Promise<{ url: string; path: string }> {
  const sb = requireSupabase();
  const path = storagePath(file, folder);
  const { error } = await sb.storage
    .from(bucket)
    .upload(path, file, { upsert: false, contentType: file.type, cacheControl: "3600" });
  if (error) throw new Error(error.message);
  const { data } = sb.storage.from(bucket).getPublicUrl(path);
  return { url: data.publicUrl, path };
}

export async function uploadPrivateCv(file: File): Promise<string> {
  const path = storagePath(file, "cv");
  const { error } = await requireSupabase()
    .storage.from(CV_BUCKET)
    .upload(path, file, { upsert: false, contentType: file.type, cacheControl: "3600" });
  if (error) throw new Error(error.message);
  return path;
}

export async function uploadProjectDraftAsset(file: File, draftId: string): Promise<string> {
  validateProjectDraftImage(file);

  const sb = requireSupabase();
  const userId = await authenticatedUserId();
  const path = projectDraftStoragePath(file, userId, draftId);
  if (!isValidProjectDraftAssetPath(path, userId, draftId)) {
    throw new Error("Le chemin de l’image de brouillon est invalide.");
  }
  const { error } = await sb.storage.from(PROJECT_DRAFT_ASSETS_BUCKET).upload(path, file, {
    upsert: false,
    contentType: file.type,
    cacheControl: "3600",
  });
  if (error) throw new Error(error.message);
  return path;
}

export async function createProjectDraftAssetUploadPath(
  file: File,
  draftId: string,
): Promise<ProjectDraftAssetUploadPath> {
  validateProjectDraftImage(file);
  const userId = await authenticatedUserId();
  return { path: projectDraftStoragePath(file, userId, draftId), userId };
}

export async function uploadReservedProjectDraftAsset(
  file: File,
  draftId: string,
  path: string,
  expectedUserId: string,
): Promise<void> {
  validateProjectDraftImage(file);
  const sb = requireSupabase();
  const userId = await authenticatedUserId();
  if (userId !== expectedUserId || !isValidProjectDraftAssetPath(path, userId, draftId)) {
    throw new Error("Le chemin réservé ne correspond pas à cet utilisateur et à ce brouillon.");
  }

  const { data: isLeaseValid, error: verificationError } = await sb.rpc(
    "verify_project_draft_asset_lease",
    { p_draft_id: draftId, p_storage_path: path },
  );
  if (verificationError) throw new Error(verificationError.message);
  if (isLeaseValid !== true) {
    throw new Error("La réservation du fichier est invalide ou expirée.");
  }

  const { error } = await sb.storage.from(PROJECT_DRAFT_ASSETS_BUCKET).upload(path, file, {
    upsert: false,
    contentType: file.type,
    cacheControl: "3600",
  });
  if (error) throw new Error(error.message);
}

export async function createProjectDraftAssetPreview(
  path: string,
): Promise<ProjectDraftAssetPreview> {
  const pendingRequest = projectDraftPreviewRequests.get(path);
  if (pendingRequest) return pendingRequest;

  const cachedPreview = projectDraftPreviewCache.get(path);
  if (
    cachedPreview &&
    cachedPreview.expiresAt - Date.now() > PROJECT_DRAFT_PREVIEW_RENEWAL_MARGIN_MS
  ) {
    return cachedPreview;
  }

  const requestStartedAt = Date.now();
  const request = (async (): Promise<ProjectDraftAssetPreview> => {
    const { data, error } = await requireSupabase()
      .storage.from(PROJECT_DRAFT_ASSETS_BUCKET)
      .createSignedUrl(path, PROJECT_DRAFT_PREVIEW_TTL_SECONDS);
    if (error) throw new Error(error.message);

    const preview = {
      url: data.signedUrl,
      expiresAt: requestStartedAt + PROJECT_DRAFT_PREVIEW_TTL_SECONDS * 1000,
    };
    projectDraftPreviewCache.delete(path);
    projectDraftPreviewCache.set(path, preview);

    for (const [cachedPath, cachedValue] of projectDraftPreviewCache) {
      if (cachedValue.expiresAt <= Date.now()) projectDraftPreviewCache.delete(cachedPath);
    }
    while (projectDraftPreviewCache.size > PROJECT_DRAFT_PREVIEW_CACHE_LIMIT) {
      const oldestPath = projectDraftPreviewCache.keys().next().value;
      if (!oldestPath) break;
      projectDraftPreviewCache.delete(oldestPath);
    }

    return preview;
  })();

  projectDraftPreviewRequests.set(path, request);
  try {
    return await request;
  } finally {
    if (projectDraftPreviewRequests.get(path) === request) {
      projectDraftPreviewRequests.delete(path);
    }
  }
}

export async function removeFile(bucket: string, path: string | null | undefined) {
  if (!path) return;
  const { error } = await requireSupabase().storage.from(bucket).remove([path]);
  if (error) throw new Error(error.message);
}

/** Extracts the storage path from a public URL of the given bucket. */
export function pathFromUrl(bucket: string, url: string | null): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length).split("?")[0] ?? "");
}

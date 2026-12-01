import { requireSupabase } from "./supabase";

export const IMAGES_BUCKET = "portfolio-images";
export const CV_BUCKET = "cv";

function storagePath(file: File, folder: string): string {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
  return `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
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

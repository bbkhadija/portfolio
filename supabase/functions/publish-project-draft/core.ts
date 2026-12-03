export const PRIVATE_BUCKET = "project-draft-assets";
export const PUBLIC_BUCKET = "portfolio-images";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRIVATE_PATH = /^([0-9a-f-]{36})\/([0-9a-f-]{36})\/([0-9]+-[a-z0-9]{6}\.[a-z0-9]{1,10})$/i;

export type DraftForPublication = {
  id: string;
  project_id: string | null;
  created_by: string | null;
  draft_version: number;
  cover_source: "none" | "url" | "private";
  cover_url: string | null;
  cover_private_path: string | null;
};

export type DraftImageForPublication = {
  id: string;
  source_kind: "published" | "private" | "external";
  published_image_id: string | null;
  private_path: string | null;
  external_url: string | null;
};

export type PrivateAssetManifestEntry = {
  kind: "cover" | "gallery";
  draft_image_id: string | null;
  source_path: string;
  target_path: string;
  public_url: string;
};

export type PublicationReceipt = {
  request_id: string;
  draft_id: string;
  draft_version: number;
  project_id: string;
  project_slug: string;
  published_by: string | null;
  published_at: string;
};

export interface PublicationAdapter {
  loadDraft(draftId: string): Promise<{
    draft: DraftForPublication;
    images: DraftImageForPublication[];
    projectSlug: string;
  }>;
  copyPrivateAsset(sourcePath: string, targetPath: string): Promise<string>;
  publish(
    draftId: string,
    adminId: string,
    expectedVersion: number,
    privateAssets: PrivateAssetManifestEntry[],
  ): Promise<PublicationReceipt>;
}

type DraftQueryError = {
  code?: unknown;
  message?: unknown;
  details?: unknown;
};

function safeDiagnostic(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return value
    .replace(/\bBearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[redacted-token]")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "[redacted-id]")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted-email]")
    .replace(/https?:\/\/[^\s"'<>]+/gi, "[redacted-url]")
    .slice(0, 512);
}

export function classifyDraftLoadFailure(
  error: DraftQueryError | null,
  hasNoData: boolean,
): {
  kind: "not_found" | "row_count" | "database_error";
  message: string;
  diagnostic: { code: string | null; message: string | null; details: string | null };
} {
  const diagnostic = {
    code: safeDiagnostic(error?.code),
    message: safeDiagnostic(error?.message),
    details: safeDiagnostic(error?.details),
  };
  const rowCount = diagnostic.details?.match(/\bcontains\s+(\d+)\s+rows?\b/i)?.[1];

  if (error?.code === "PGRST116" && rowCount === "0") {
    return {
      kind: "not_found",
      message: "The project draft was not found.",
      diagnostic,
    };
  }
  if (error?.code === "PGRST116") {
    return {
      kind: "row_count",
      message: "The project draft lookup did not return exactly one row.",
      diagnostic,
    };
  }
  if (!error && hasNoData) {
    return {
      kind: "not_found",
      message: "The project draft was not found.",
      diagnostic,
    };
  }
  return {
    kind: "database_error",
    message: "The project draft could not be loaded due to a database or configuration error.",
    diagnostic,
  };
}

function isPrivateDraftPath(path: string, adminId: string, draftId: string): boolean {
  const match = PRIVATE_PATH.exec(path);
  return (
    match !== null &&
    match[1]?.toLowerCase() === adminId.toLowerCase() &&
    match[2]?.toLowerCase() === draftId.toLowerCase() &&
    !path.includes("\\")
  );
}

function publicAssetPath(
  draftId: string,
  draftVersion: number,
  kind: "cover" | "gallery",
  imageId?: string,
): string {
  return kind === "cover"
    ? `project-publications/${draftId}/${draftVersion}/cover`
    : `project-publications/${draftId}/${draftVersion}/gallery/${imageId}`;
}

function assertPublicUrl(value: string, path: string): void {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Storage returned an invalid public image URL.");
  }
  const expectedSuffix = `/storage/v1/object/public/${PUBLIC_BUCKET}/${path}`;
  if (
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    !url.pathname.endsWith(expectedSuffix)
  ) {
    throw new Error("Storage returned a URL outside the public portfolio image bucket.");
  }
}

function assertReceipt(value: PublicationReceipt, draftId: string, draftVersion: number): void {
  if (
    !value ||
    !UUID.test(value.request_id) ||
    value.draft_id !== draftId ||
    value.draft_version !== draftVersion ||
    !UUID.test(value.project_id) ||
    !value.project_slug ||
    !value.published_at
  ) {
    throw new Error("The publication RPC returned an invalid receipt.");
  }
}

export async function publishDraft(
  adapter: PublicationAdapter,
  draftId: string,
  adminId: string,
): Promise<PublicationReceipt> {
  if (!UUID.test(draftId) || !UUID.test(adminId)) {
    throw new Error("A valid draft and administrator are required.");
  }

  const { draft, images, projectSlug } = await adapter.loadDraft(draftId);
  if (
    draft.id !== draftId ||
    draft.created_by !== adminId ||
    !Number.isSafeInteger(draft.draft_version) ||
    draft.draft_version < 1 ||
    !projectSlug.trim()
  ) {
    throw new Error("The draft is unavailable or is not owned by this administrator.");
  }

  const privateAssets: PrivateAssetManifestEntry[] = [];
  const copy = async (kind: "cover" | "gallery", sourcePath: string, imageId: string | null) => {
    if (!isPrivateDraftPath(sourcePath, adminId, draftId)) {
      throw new Error("A private image path does not match this administrator and draft.");
    }

    const targetPath = publicAssetPath(draftId, draft.draft_version, kind, imageId ?? undefined);
    const publicUrl = await adapter.copyPrivateAsset(sourcePath, targetPath);
    assertPublicUrl(publicUrl, targetPath);
    privateAssets.push({
      kind,
      draft_image_id: imageId,
      source_path: sourcePath,
      target_path: targetPath,
      public_url: publicUrl,
    });
  };

  if (draft.cover_source === "private") {
    if (!draft.cover_private_path) throw new Error("The private draft cover path is missing.");
    await copy("cover", draft.cover_private_path, null);
  } else if (draft.cover_source === "url") {
    if (
      !draft.cover_url ||
      !/^https?:\/\//i.test(draft.cover_url) ||
      draft.cover_private_path !== null
    ) {
      throw new Error("The draft cover URL is invalid.");
    }
  } else if (
    draft.cover_source !== "none" ||
    draft.cover_private_path !== null ||
    draft.cover_url !== null
  ) {
    throw new Error("The draft cover source is inconsistent.");
  }

  const seenImageIds = new Set<string>();
  for (const image of images) {
    if (!UUID.test(image.id) || seenImageIds.has(image.id)) {
      throw new Error("The draft gallery contains a duplicate or invalid image.");
    }
    seenImageIds.add(image.id);

    if (image.source_kind === "private") {
      if (!image.private_path || image.published_image_id || image.external_url) {
        throw new Error("A private gallery image has inconsistent source data.");
      }
      await copy("gallery", image.private_path, image.id);
    } else if (image.source_kind === "published") {
      if (!image.published_image_id || image.private_path || image.external_url) {
        throw new Error("A published gallery reference has inconsistent source data.");
      }
    } else if (image.source_kind === "external") {
      if (
        image.published_image_id ||
        image.private_path ||
        !image.external_url ||
        !/^https?:\/\//i.test(image.external_url)
      ) {
        throw new Error("An external gallery image has inconsistent source data.");
      }
    } else {
      throw new Error("The draft gallery contains an unsupported image source.");
    }
  }

  const receipt = await adapter.publish(draftId, adminId, draft.draft_version, privateAssets);
  assertReceipt(receipt, draftId, draft.draft_version);
  return receipt;
}

import {
  releaseProjectDraftAssetLease,
  reserveProjectDraftAssetLease,
  saveProjectDraft,
  verifyProjectDraftAssetLease,
  type ProjectDraftAssetLease,
} from "./projectDrafts";
import { createProjectDraftAssetUploadPath, uploadReservedProjectDraftAsset } from "./storage";
import type { ProjectDraft, ProjectDraftContent } from "./types";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Une erreur inattendue est survenue.";
}

export async function uploadProjectDraftCoverWithLease(
  file: File,
  draftId: string,
  onLeaseReserved: (lease: ProjectDraftAssetLease) => void,
  onLeaseReleased: (storagePath: string) => void,
): Promise<ProjectDraftAssetLease> {
  let uploadTarget: Awaited<ReturnType<typeof createProjectDraftAssetUploadPath>> | null = null;
  let lease: ProjectDraftAssetLease | null = null;

  try {
    uploadTarget = await createProjectDraftAssetUploadPath(file, draftId);
    lease = await reserveProjectDraftAssetLease(draftId, uploadTarget.path);
    onLeaseReserved(lease);
    await uploadReservedProjectDraftAsset(file, draftId, uploadTarget.path, uploadTarget.userId);
    return lease;
  } catch (error) {
    let releaseError: unknown = null;
    if (uploadTarget && lease) {
      try {
        await releaseProjectDraftAssetLease({
          draft_id: draftId,
          storage_path: uploadTarget.path,
        });
      } catch (failure) {
        releaseError = failure;
      } finally {
        if (lease) onLeaseReleased(uploadTarget.path);
      }
    }

    if (releaseError) {
      throw new Error(
        `${errorMessage(error)} La réservation n’a pas pu être libérée et expirera automatiquement : ${errorMessage(releaseError)}`,
      );
    }
    throw error;
  }
}

export type SaveProjectDraftWithLeasesResult = {
  draft: ProjectDraft;
  releaseErrors: string[];
};

export async function saveProjectDraftWithAssetLeases(
  draftId: string,
  content: ProjectDraftContent,
  leases: ProjectDraftAssetLease[],
): Promise<SaveProjectDraftWithLeasesResult> {
  const pendingCoverPath = content.cover_source === "private" ? content.cover_private_path : null;
  const coverLease = pendingCoverPath
    ? leases.find((lease) => lease.storage_path === pendingCoverPath)
    : undefined;

  if (coverLease && !(await verifyProjectDraftAssetLease(coverLease))) {
    throw new Error("La réservation de la nouvelle couverture a expiré. Téléversez-la à nouveau.");
  }

  const draft = await saveProjectDraft(draftId, content);
  const savedCoverPath = draft.cover_source === "private" ? draft.cover_private_path : null;
  const savedCoverLease = savedCoverPath
    ? leases.find((lease) => lease.draft_id === draft.id && lease.storage_path === savedCoverPath)
    : undefined;
  const releaseErrors: string[] = [];

  if (savedCoverLease) {
    try {
      await releaseProjectDraftAssetLease(savedCoverLease);
    } catch (error) {
      releaseErrors.push(errorMessage(error));
    }
  }

  return { draft, releaseErrors };
}

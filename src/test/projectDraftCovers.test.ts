import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  reserveLease,
  releaseLease,
  saveDraft,
  verifyLease,
  createUploadPath,
  uploadReservedAsset,
} = vi.hoisted(() => ({
  reserveLease: vi.fn(),
  releaseLease: vi.fn(),
  saveDraft: vi.fn(),
  verifyLease: vi.fn(),
  createUploadPath: vi.fn(),
  uploadReservedAsset: vi.fn(),
}));

vi.mock("@/lib/projectDrafts", () => ({
  reserveProjectDraftAssetLease: reserveLease,
  releaseProjectDraftAssetLease: releaseLease,
  saveProjectDraft: saveDraft,
  verifyProjectDraftAssetLease: verifyLease,
}));

vi.mock("@/lib/storage", () => ({
  createProjectDraftAssetUploadPath: createUploadPath,
  uploadReservedProjectDraftAsset: uploadReservedAsset,
}));

import {
  saveProjectDraftWithAssetLeases,
  uploadProjectDraftCoverWithLease,
} from "@/lib/projectDraftCovers";
import type { ProjectDraftAssetLease } from "@/lib/projectDrafts";
import type { ProjectDraft, ProjectDraftContent } from "@/lib/types";

const lease: ProjectDraftAssetLease = {
  draft_id: "draft-1",
  storage_path: "admin-1/draft-1/cover.png",
  expires_at: "2030-01-02T00:00:00.000Z",
};

const content = {
  cover_source: "private",
  cover_private_path: lease.storage_path,
} as ProjectDraftContent;

const savedDraft = {
  id: lease.draft_id,
  cover_source: "private",
  cover_private_path: lease.storage_path,
} as ProjectDraft;

describe("private project draft cover leases", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createUploadPath.mockResolvedValue({
      path: lease.storage_path,
      userId: "admin-1",
    });
    reserveLease.mockResolvedValue(lease);
    releaseLease.mockResolvedValue(undefined);
    uploadReservedAsset.mockResolvedValue(undefined);
    verifyLease.mockResolvedValue(true);
    saveDraft.mockResolvedValue(savedDraft);
  });

  it("reserves the path before uploading and retains the lease until save", async () => {
    const calls: string[] = [];
    createUploadPath.mockImplementation(async () => {
      calls.push("path");
      return { path: lease.storage_path, userId: "admin-1" };
    });
    reserveLease.mockImplementation(async () => {
      calls.push("reserve");
      return lease;
    });
    uploadReservedAsset.mockImplementation(async () => {
      calls.push("upload");
    });
    const onLeaseReserved = vi.fn();

    await expect(
      uploadProjectDraftCoverWithLease(
        new File(["image"], "cover.png"),
        lease.draft_id,
        onLeaseReserved,
        vi.fn(),
      ),
    ).resolves.toEqual(lease);

    expect(calls).toEqual(["path", "reserve", "upload"]);
    expect(onLeaseReserved).toHaveBeenCalledWith(lease);
    expect(releaseLease).not.toHaveBeenCalled();
  });

  it("releases the reservation when the upload fails", async () => {
    uploadReservedAsset.mockRejectedValue(new Error("storage unavailable"));
    const onLeaseReleased = vi.fn();

    await expect(
      uploadProjectDraftCoverWithLease(
        new File(["image"], "cover.png"),
        lease.draft_id,
        vi.fn(),
        onLeaseReleased,
      ),
    ).rejects.toThrow("storage unavailable");

    expect(releaseLease).toHaveBeenCalledWith({
      draft_id: lease.draft_id,
      storage_path: lease.storage_path,
    });
    expect(onLeaseReleased).toHaveBeenCalledWith(lease.storage_path);
  });

  it("does not upload or release when reservation is rejected", async () => {
    reserveLease.mockRejectedValue(new Error("path belongs to another administrator"));

    await expect(
      uploadProjectDraftCoverWithLease(
        new File(["image"], "cover.png"),
        lease.draft_id,
        vi.fn(),
        vi.fn(),
      ),
    ).rejects.toThrow("path belongs to another administrator");

    expect(uploadReservedAsset).not.toHaveBeenCalled();
    expect(releaseLease).not.toHaveBeenCalled();
  });

  it("verifies and saves before releasing a lease", async () => {
    const calls: string[] = [];
    verifyLease.mockImplementation(async () => {
      calls.push("verify");
      return true;
    });
    saveDraft.mockImplementation(async () => {
      calls.push("save");
      return savedDraft;
    });
    releaseLease.mockImplementation(async () => {
      calls.push("release");
    });

    await saveProjectDraftWithAssetLeases(lease.draft_id, content, [lease]);

    expect(calls).toEqual(["verify", "save", "release"]);
    expect(releaseLease).toHaveBeenCalledTimes(1);
    expect(releaseLease).toHaveBeenCalledWith(lease);
  });

  it("releases only the lease matching the saved replacement cover", async () => {
    const previousLease = {
      ...lease,
      storage_path: "admin-1/draft-1/previous-cover.png",
    };
    const calls: string[] = [];
    verifyLease.mockImplementation(async (verifiedLease: ProjectDraftAssetLease) => {
      calls.push(`verify:${verifiedLease.storage_path}`);
      return true;
    });
    saveDraft.mockImplementation(async () => {
      calls.push("save");
      return savedDraft;
    });
    releaseLease.mockImplementation(async (releasedLease: ProjectDraftAssetLease) => {
      calls.push(`release:${releasedLease.storage_path}`);
    });

    await saveProjectDraftWithAssetLeases(lease.draft_id, content, [previousLease, lease]);

    expect(calls).toEqual([
      `verify:${lease.storage_path}`,
      "save",
      `release:${lease.storage_path}`,
    ]);
    expect(releaseLease).toHaveBeenCalledTimes(1);
    expect(releaseLease).toHaveBeenCalledWith(lease);
  });

  it("matches the lease against the cover path returned by the saved draft", async () => {
    const persistedLease: ProjectDraftAssetLease = {
      ...lease,
      storage_path: "admin-1/draft-1/persisted-cover.png",
    };
    saveDraft.mockResolvedValue({
      ...savedDraft,
      cover_private_path: persistedLease.storage_path,
    });

    await saveProjectDraftWithAssetLeases(lease.draft_id, content, [lease, persistedLease]);

    expect(verifyLease).toHaveBeenCalledWith(lease);
    expect(releaseLease).toHaveBeenCalledTimes(1);
    expect(releaseLease).toHaveBeenCalledWith(persistedLease);
  });

  it("does not release leases when the saved draft has no new private cover", async () => {
    const previousLease = {
      ...lease,
      storage_path: "admin-1/draft-1/previous-cover.png",
    };
    const contentWithoutCover = {
      ...content,
      cover_source: "none",
      cover_private_path: null,
    } as ProjectDraftContent;
    saveDraft.mockResolvedValue({
      ...savedDraft,
      cover_source: "none",
      cover_private_path: null,
    });

    await saveProjectDraftWithAssetLeases(lease.draft_id, contentWithoutCover, [
      previousLease,
      lease,
    ]);

    expect(verifyLease).not.toHaveBeenCalled();
    expect(releaseLease).not.toHaveBeenCalled();
  });

  it("retains the lease if saving fails", async () => {
    saveDraft.mockRejectedValue(new Error("database unavailable"));

    await expect(saveProjectDraftWithAssetLeases(lease.draft_id, content, [lease])).rejects.toThrow(
      "database unavailable",
    );

    expect(releaseLease).not.toHaveBeenCalled();
  });

  it("reports a failed release after the draft has been saved", async () => {
    releaseLease.mockRejectedValue(new Error("release rpc failed"));

    const result = await saveProjectDraftWithAssetLeases(lease.draft_id, content, [lease]);

    expect(result.draft).toEqual(savedDraft);
    expect(result.releaseErrors).toEqual(["release rpc failed"]);
  });
});

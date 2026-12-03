import { beforeEach, describe, expect, it, vi } from "vitest";

const { getUser, rpc, upload, storageFrom } = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
  upload: vi.fn(),
  storageFrom: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  requireSupabase: () => ({
    auth: { getUser },
    rpc,
    storage: {
      from: (bucket: string) => {
        storageFrom(bucket);
        return { upload };
      },
    },
  }),
}));

import {
  isValidProjectDraftAssetPath,
  PROJECT_DRAFT_ASSETS_BUCKET,
  uploadProjectDraftAsset,
  uploadReservedProjectDraftAsset,
} from "@/lib/storage";

describe("reserved project draft cover uploads", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects a path belonging to another administrator before RPC or Storage access", async () => {
    getUser.mockResolvedValue({
      data: { user: { id: "current-admin" } },
      error: null,
    });

    await expect(
      uploadReservedProjectDraftAsset(
        new File(["image"], "cover.png", { type: "image/png" }),
        "draft-1",
        "different-admin/draft-1/cover.png",
        "different-admin",
      ),
    ).rejects.toThrow("Le chemin réservé ne correspond pas à cet utilisateur");

    expect(rpc).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it("verifies the lease before uploading to the private bucket with upsert disabled", async () => {
    getUser.mockResolvedValue({
      data: { user: { id: "current-admin" } },
      error: null,
    });
    rpc.mockResolvedValue({ data: true, error: null });
    upload.mockResolvedValue({ error: null });

    await uploadReservedProjectDraftAsset(
      new File(["image"], "cover.png", { type: "image/png" }),
      "draft-1",
      "current-admin/draft-1/cover.png",
      "current-admin",
    );

    expect(rpc).toHaveBeenCalledWith("verify_project_draft_asset_lease", {
      p_draft_id: "draft-1",
      p_storage_path: "current-admin/draft-1/cover.png",
    });
    expect(upload).toHaveBeenCalledWith(
      "current-admin/draft-1/cover.png",
      expect.any(File),
      expect.objectContaining({ upsert: false }),
    );
    expect(storageFrom).toHaveBeenCalledWith(PROJECT_DRAFT_ASSETS_BUCKET);
  });

  it("generates a three-segment gallery path even for a filename with path characters", async () => {
    getUser.mockResolvedValue({
      data: { user: { id: "current-admin" } },
      error: null,
    });
    upload.mockResolvedValue({ error: null });

    const path = await uploadProjectDraftAsset(
      new File(["image"], "cover.png/extra", { type: "image/png" }),
      "draft-1",
    );

    expect(path.split("/")).toHaveLength(3);
    expect(path).not.toContain("\\");
    expect(isValidProjectDraftAssetPath(path, "current-admin", "draft-1")).toBe(true);
    expect(upload).toHaveBeenCalledWith(
      path,
      expect.any(File),
      expect.objectContaining({ upsert: false }),
    );
  });

  it.each([
    ["extra path segment", "admin/draft/file/extra"],
    ["backslash", "admin/draft/file\\extra"],
    ["empty segment", "admin//file"],
    ["empty filename", "admin/draft/"],
    ["outer whitespace", "admin/draft/file "],
  ])("rejects gallery paths with %s", (_description, path) => {
    expect(isValidProjectDraftAssetPath(path, "admin", "draft")).toBe(false);
  });
});

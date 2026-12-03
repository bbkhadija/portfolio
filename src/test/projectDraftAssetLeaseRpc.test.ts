import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@/lib/supabase", () => ({
  requireSupabase: () => ({ rpc }),
}));

import { renewProjectDraftAssetLease, reserveProjectDraftAssetLease } from "@/lib/projectDrafts";

describe("project draft asset lease RPCs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renews an active lease through the server-controlled RPC", async () => {
    const expiresAt = "2030-01-02T00:00:00.000Z";
    rpc.mockResolvedValue({ data: expiresAt, error: null });

    await expect(
      renewProjectDraftAssetLease({
        draft_id: "draft-1",
        storage_path: "admin-1/draft-1/cover.png",
      }),
    ).resolves.toBe(expiresAt);

    expect(rpc).toHaveBeenCalledWith("renew_project_draft_asset_lease", {
      p_draft_id: "draft-1",
      p_storage_path: "admin-1/draft-1/cover.png",
    });
  });

  it("does not accept an invalid expiry returned by the reservation RPC", async () => {
    rpc.mockResolvedValue({ data: null, error: null });

    await expect(
      reserveProjectDraftAssetLease("draft-1", "admin-1/draft-1/cover.png"),
    ).rejects.toThrow("expiration valide");
  });

  it("surfaces lease renewal errors instead of treating them as success", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: "No active reservation exists for this path" },
    });

    await expect(
      renewProjectDraftAssetLease({
        draft_id: "draft-1",
        storage_path: "admin-1/draft-1/cover.png",
      }),
    ).rejects.toThrow("No active reservation exists for this path");
  });
});

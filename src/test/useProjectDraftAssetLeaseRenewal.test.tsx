import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { renewProjectDraftAssetLease, getSupabase } = vi.hoisted(() => ({
  renewProjectDraftAssetLease: vi.fn(),
  getSupabase: vi.fn(),
}));

vi.mock("@/lib/projectDrafts", () => ({
  renewProjectDraftAssetLease,
}));

vi.mock("@/lib/supabase", () => ({ getSupabase }));

import { useProjectDraftAssetLeaseRenewal } from "@/hooks/useProjectDraftAssetLeaseRenewal";
import type { ProjectDraftAssetLease } from "@/lib/projectDrafts";

type AuthChangeCallback = (event: string, session: { user: { id: string } } | null) => void;
let authChangeCallback: AuthChangeCallback | null = null;

const lease: ProjectDraftAssetLease = {
  draft_id: "draft-1",
  storage_path: "admin-1/draft-1/cover.png",
  expires_at: "2030-01-02T00:00:00.000Z",
};
const leases = [lease];

describe("useProjectDraftAssetLeaseRenewal", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2030-01-01T00:00:00.000Z"));
    renewProjectDraftAssetLease.mockReset();
    authChangeCallback = null;
    getSupabase.mockReturnValue({
      auth: {
        onAuthStateChange: (callback: AuthChangeCallback) => {
          authChangeCallback = callback;
          return { data: { subscription: { unsubscribe: vi.fn() } } };
        },
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function changeSession(userId: string | null) {
    act(() => {
      authChangeCallback?.("SIGNED_IN", userId ? { user: { id: userId } } : null);
    });
  }

  it("renews the lease before its server expiry while the editor is mounted", async () => {
    const expiresAt = "2030-01-03T00:00:00.000Z";
    renewProjectDraftAssetLease.mockResolvedValue(expiresAt);
    const onLeaseRenewed = vi.fn();

    renderHook(() => useProjectDraftAssetLeaseRenewal(leases, "draft-1", onLeaseRenewed));
    changeSession("admin-1");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(12 * 60 * 60 * 1000 - 1);
    });
    expect(renewProjectDraftAssetLease).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });

    expect(renewProjectDraftAssetLease).toHaveBeenCalledWith(lease, expect.any(AbortSignal));
    expect(onLeaseRenewed).toHaveBeenCalledWith(lease, expiresAt);
  });

  it("stops scheduling renewals on unmount without releasing the lease", async () => {
    renewProjectDraftAssetLease.mockResolvedValue("2030-01-03T00:00:00.000Z");
    const onLeaseRenewed = vi.fn();
    const { unmount } = renderHook(() =>
      useProjectDraftAssetLeaseRenewal(leases, "draft-1", onLeaseRenewed),
    );
    changeSession("admin-1");

    unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    });

    expect(renewProjectDraftAssetLease).not.toHaveBeenCalled();
    expect(onLeaseRenewed).not.toHaveBeenCalled();
  });

  it("retries after an automatic renewal failure while the lease is still active", async () => {
    renewProjectDraftAssetLease
      .mockRejectedValueOnce(new Error("temporary network error"))
      .mockResolvedValueOnce("2030-01-03T00:00:00.000Z");
    const onLeaseRenewed = vi.fn();
    const { result } = renderHook(() =>
      useProjectDraftAssetLeaseRenewal(leases, "draft-1", onLeaseRenewed),
    );
    changeSession("admin-1");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(12 * 60 * 60 * 1000);
    });
    expect(result.current.errors[lease.storage_path]).toBe("temporary network error");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    });

    expect(renewProjectDraftAssetLease).toHaveBeenCalledTimes(2);
    expect(onLeaseRenewed).toHaveBeenCalledTimes(1);
    expect(result.current.errors[lease.storage_path]).toBeUndefined();
  });

  it("aborts an in-flight renewal and ignores old leases after the user changes", async () => {
    let resolveRequest!: (expiresAt: string) => void;
    renewProjectDraftAssetLease.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          resolveRequest = resolve;
        }),
    );
    const onLeaseRenewed = vi.fn();
    renderHook(() => useProjectDraftAssetLeaseRenewal(leases, "draft-1", onLeaseRenewed));
    changeSession("admin-1");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(12 * 60 * 60 * 1000);
    });
    const signal = renewProjectDraftAssetLease.mock.calls[0]?.[1] as AbortSignal;
    expect(signal.aborted).toBe(false);

    changeSession("admin-2");
    expect(signal.aborted).toBe(true);

    await act(async () => {
      resolveRequest("2030-01-03T00:00:00.000Z");
      await Promise.resolve();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    });

    expect(renewProjectDraftAssetLease).toHaveBeenCalledTimes(1);
    expect(onLeaseRenewed).not.toHaveBeenCalled();
  });
});

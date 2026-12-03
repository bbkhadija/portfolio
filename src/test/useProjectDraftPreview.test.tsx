import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createProjectDraftAssetPreview } = vi.hoisted(() => ({
  createProjectDraftAssetPreview: vi.fn(),
}));

vi.mock("@/lib/storage", () => ({
  createProjectDraftAssetPreview,
  PROJECT_DRAFT_PREVIEW_RENEWAL_MARGIN_MS: 60_000,
}));

import { useProjectDraftPreview } from "@/hooks/useProjectDraftPreview";

async function flushPreviewPromise() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("useProjectDraftPreview", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    createProjectDraftAssetPreview.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renews the signed URL before it expires", async () => {
    createProjectDraftAssetPreview.mockImplementation(async () => ({
      url: `signed-${createProjectDraftAssetPreview.mock.calls.length}`,
      expiresAt: Date.now() + 600_000,
    }));

    const { result } = renderHook(() => useProjectDraftPreview("user/draft/image.jpg"));
    await flushPreviewPromise();

    expect(result.current.url).toBe("signed-1");
    expect(createProjectDraftAssetPreview).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(540_000);
    });

    expect(createProjectDraftAssetPreview).toHaveBeenCalledTimes(2);
    expect(createProjectDraftAssetPreview).toHaveBeenLastCalledWith("user/draft/image.jpg");
    expect(result.current.url).toBe("signed-2");
  });

  it("keeps the previous preview on renewal failure and supports retry", async () => {
    createProjectDraftAssetPreview
      .mockResolvedValueOnce({ url: "signed-old", expiresAt: Date.now() + 600_000 })
      .mockRejectedValueOnce(new Error("Storage unavailable"))
      .mockResolvedValueOnce({ url: "signed-new", expiresAt: Date.now() + 600_000 });

    const { result } = renderHook(() => useProjectDraftPreview("user/draft/image.jpg"));
    await flushPreviewPromise();
    expect(result.current.url).toBe("signed-old");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(540_000);
    });

    expect(result.current.url).toBe("signed-old");
    expect(result.current.error).toBe("Storage unavailable");

    act(() => result.current.retry());
    await flushPreviewPromise();

    expect(createProjectDraftAssetPreview).toHaveBeenCalledTimes(3);
    expect(createProjectDraftAssetPreview).toHaveBeenLastCalledWith("user/draft/image.jpg");
    expect(result.current.url).toBe("signed-new");
    expect(result.current.error).toBeNull();
  });

  it("clears the renewal timer when the preview is unmounted", async () => {
    createProjectDraftAssetPreview.mockResolvedValue({
      url: "signed-image",
      expiresAt: Date.now() + 600_000,
    });

    const { unmount } = renderHook(() => useProjectDraftPreview("user/draft/image.jpg"));
    await flushPreviewPromise();
    unmount();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_200_000);
    });

    expect(createProjectDraftAssetPreview).toHaveBeenCalledTimes(1);
  });
});

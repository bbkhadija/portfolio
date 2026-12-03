import { beforeEach, describe, expect, it, vi } from "vitest";

const { createSignedUrl } = vi.hoisted(() => ({
  createSignedUrl: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  requireSupabase: () => ({
    storage: {
      from: (bucket: string) => ({
        createSignedUrl: (path: string, expiresIn: number) =>
          createSignedUrl(bucket, path, expiresIn),
      }),
    },
  }),
}));

import {
  createProjectDraftAssetPreview,
  PROJECT_DRAFT_ASSETS_BUCKET,
  PROJECT_DRAFT_PREVIEW_TTL_SECONDS,
} from "@/lib/storage";

describe("project draft signed preview URLs", () => {
  beforeEach(() => {
    createSignedUrl.mockReset();
  });

  it("coalesces concurrent signing requests for the same path", async () => {
    const path = `test/${crypto.randomUUID()}/image.png`;
    let resolveRequest!: (value: { data: { signedUrl: string }; error: null }) => void;
    createSignedUrl.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
    );

    const first = createProjectDraftAssetPreview(path);
    const second = createProjectDraftAssetPreview(path);

    expect(createSignedUrl).toHaveBeenCalledTimes(1);
    expect(createSignedUrl).toHaveBeenCalledWith(
      PROJECT_DRAFT_ASSETS_BUCKET,
      path,
      PROJECT_DRAFT_PREVIEW_TTL_SECONDS,
    );

    resolveRequest({ data: { signedUrl: "https://example.test/signed" }, error: null });
    await expect(first).resolves.toEqual(await second);
  });

  it("reuses a still-valid URL without another Supabase request", async () => {
    const path = `test/${crypto.randomUUID()}/image.png`;
    createSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://example.test/signed" },
      error: null,
    });

    const first = await createProjectDraftAssetPreview(path);
    const second = await createProjectDraftAssetPreview(path);

    expect(second).toEqual(first);
    expect(createSignedUrl).toHaveBeenCalledTimes(1);
  });
});

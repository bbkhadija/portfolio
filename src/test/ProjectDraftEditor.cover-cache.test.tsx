import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadProjectDraft: vi.fn(),
  createProjectDraftImage: vi.fn(),
  deleteProjectDraftImage: vi.fn(),
  updateProjectDraftImage: vi.fn(),
  saveProjectDraftWithAssetLeases: vi.fn(),
  uploadProjectDraftCoverWithLease: vi.fn(),
  createSignedUrl: vi.fn(),
}));

vi.mock("@/lib/projectDrafts", () => ({
  loadProjectDraft: mocks.loadProjectDraft,
  createProjectDraftImage: mocks.createProjectDraftImage,
  deleteProjectDraftImage: mocks.deleteProjectDraftImage,
  updateProjectDraftImage: mocks.updateProjectDraftImage,
}));

vi.mock("@/lib/projectDraftCovers", () => ({
  saveProjectDraftWithAssetLeases: mocks.saveProjectDraftWithAssetLeases,
  uploadProjectDraftCoverWithLease: mocks.uploadProjectDraftCoverWithLease,
}));

vi.mock("@/lib/supabase", () => ({
  requireSupabase: () => ({
    storage: {
      from: (bucket: string) => ({
        createSignedUrl: (path: string, expiresIn: number) =>
          mocks.createSignedUrl(bucket, path, expiresIn),
      }),
    },
  }),
}));

vi.mock("@/hooks/useProjectDraftAssetLeaseRenewal", () => ({
  useProjectDraftAssetLeaseRenewal: () => ({ errors: {}, retry: vi.fn() }),
}));

import { ProjectDraftEditor } from "@/components/admin/ProjectDraftEditor";
import type { ProjectDraft } from "@/lib/types";
import { PROJECT_DRAFT_ASSETS_BUCKET, PROJECT_DRAFT_PREVIEW_TTL_SECONDS } from "@/lib/storage";

const draftId = "5330beba-231a-44a6-a677-b66546a53307";
const userId = "admin-1";
const oldCoverPath = `${userId}/${draftId}/1796205364080-yq89m6.png`;
const temporaryCoverPath = `${userId}/${draftId}/1796213028309-4xnu4n.png`;
const otherTemporaryPath = `${userId}/${draftId}/1796213062381-63b3h6.png`;
const detailQueryKey = ["admin", "project-draft", draftId] as const;

function draftWithCover(path: string): ProjectDraft {
  return {
    id: draftId,
    project_id: null,
    slug: "brouillon-test",
    title: "Projet test",
    title_en: null,
    category: "Projet",
    category_en: null,
    project_type: "academique",
    short_description: null,
    short_description_en: null,
    period: null,
    period_en: null,
    cover_source: "private",
    cover_url: null,
    cover_private_path: path,
    presentation: null,
    presentation_en: null,
    context: null,
    context_en: null,
    problem: null,
    problem_en: null,
    objectives: null,
    objectives_en: null,
    role: null,
    role_en: null,
    approach: null,
    approach_en: null,
    tools: null,
    tools_en: null,
    achievements: null,
    achievements_en: null,
    results: null,
    results_en: null,
    external_url: null,
    sort_order: 0,
    base_updated_at: null,
    base_project_snapshot: null,
    base_gallery_snapshot: null,
    draft_version: 1,
    created_by: userId,
    updated_by: userId,
    created_at: "2030-01-01T00:00:00.000Z",
    updated_at: "2030-01-01T00:00:00.000Z",
  };
}

function bundleWithCover(path: string) {
  return { draft: draftWithCover(path), images: [] };
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 } },
  });
}

function EditorHarness({ queryClient }: { queryClient: QueryClient }) {
  const [open, setOpen] = useState(true);

  return (
    <QueryClientProvider client={queryClient}>
      <button type="button" onClick={() => setOpen(true)}>
        Rouvrir le brouillon
      </button>
      {open && (
        <ProjectDraftEditor
          key={draftId}
          draftId={draftId}
          project={null}
          publicationReceipt={null}
          onClose={() => setOpen(false)}
        />
      )}
    </QueryClientProvider>
  );
}

function imageInput(): HTMLInputElement {
  const coverSection = screen
    .getByRole("heading", { name: "Couverture du brouillon" })
    .closest("section");
  const input = coverSection?.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("Cover file input was not rendered.");
  return input;
}

function coverImageOrNull(): HTMLImageElement | null {
  const heading = screen.queryByRole("heading", { name: "Couverture du brouillon" });
  if (!heading) return null;
  const coverSection = heading.closest("section");
  return coverSection?.querySelector<HTMLImageElement>("img") ?? null;
}

function coverImage(): HTMLImageElement {
  const image = coverImageOrNull();
  if (!image) throw new Error("Cover preview was not rendered.");
  return image;
}

describe("ProjectDraftEditor private cover state across close and reopen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createSignedUrl.mockImplementation(async (_bucket: string, path: string) => ({
      data: { signedUrl: `signed:${path}` },
      error: null,
    }));
    mocks.loadProjectDraft.mockResolvedValue(bundleWithCover(oldCoverPath));
    mocks.uploadProjectDraftCoverWithLease.mockResolvedValue({
      draft_id: draftId,
      storage_path: temporaryCoverPath,
      expires_at: "2030-01-02T00:00:00.000Z",
    });
  });

  it("discards the unsaved form path on remount and uses the persisted path's signed URL", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(detailQueryKey, bundleWithCover(oldCoverPath));
    render(<EditorHarness queryClient={queryClient} />);

    await waitFor(() => expect(coverImage()).toHaveAttribute("src", `signed:${oldCoverPath}`));

    fireEvent.change(imageInput(), {
      target: {
        files: [new File(["new cover"], "1796213028309-4xnu4n.png", { type: "image/png" })],
      },
    });

    await waitFor(() =>
      expect(coverImage()).toHaveAttribute("src", `signed:${temporaryCoverPath}`),
    );
    expect(mocks.saveProjectDraftWithAssetLeases).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Fermer sans enregistrer les champs" }));
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: "Couverture du brouillon" })).toBeNull(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Rouvrir le brouillon" }));
    await waitFor(() => expect(coverImage()).toHaveAttribute("src", `signed:${oldCoverPath}`));

    expect(mocks.loadProjectDraft).toHaveBeenCalledWith(draftId);
    expect(mocks.saveProjectDraftWithAssetLeases).not.toHaveBeenCalled();
    expect(mocks.createSignedUrl).toHaveBeenCalledWith(
      PROJECT_DRAFT_ASSETS_BUCKET,
      temporaryCoverPath,
      PROJECT_DRAFT_PREVIEW_TTL_SECONDS,
    );
    expect(mocks.createSignedUrl).toHaveBeenCalledWith(
      PROJECT_DRAFT_ASSETS_BUCKET,
      oldCoverPath,
      PROJECT_DRAFT_PREVIEW_TTL_SECONDS,
    );

    queryClient.clear();
  });

  it("ignores a stale cached temporary path until the fresh old-cover response arrives", async () => {
    const queryClient = createTestQueryClient();
    const freshResponse = (() => {
      let resolve!: (value: ReturnType<typeof bundleWithCover>) => void;
      const promise = new Promise<ReturnType<typeof bundleWithCover>>((done) => {
        resolve = done;
      });
      return { promise, resolve };
    })();

    queryClient.setQueryData(detailQueryKey, bundleWithCover(otherTemporaryPath));
    mocks.loadProjectDraft.mockReturnValue(freshResponse.promise);

    render(
      <QueryClientProvider client={queryClient}>
        <ProjectDraftEditor
          draftId={draftId}
          project={null}
          publicationReceipt={null}
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(mocks.loadProjectDraft).toHaveBeenCalledWith(draftId);
    expect(await screen.findByText("Chargement du brouillon…")).toBeInTheDocument();
    expect(coverImageOrNull()).toBeNull();
    expect(mocks.createSignedUrl).not.toHaveBeenCalledWith(
      PROJECT_DRAFT_ASSETS_BUCKET,
      otherTemporaryPath,
      PROJECT_DRAFT_PREVIEW_TTL_SECONDS,
    );

    await act(async () => {
      freshResponse.resolve(bundleWithCover(oldCoverPath));
      await freshResponse.promise;
    });

    await waitFor(() =>
      expect(
        queryClient.getQueryData<{ draft: ProjectDraft }>(detailQueryKey)?.draft.cover_private_path,
      ).toBe(oldCoverPath),
    );

    await waitFor(() => expect(coverImage()).toHaveAttribute("src", `signed:${oldCoverPath}`));
    expect(mocks.saveProjectDraftWithAssetLeases).not.toHaveBeenCalled();
    expect(mocks.createSignedUrl).not.toHaveBeenCalledWith(
      PROJECT_DRAFT_ASSETS_BUCKET,
      otherTemporaryPath,
      PROJECT_DRAFT_PREVIEW_TTL_SECONDS,
    );

    queryClient.clear();
  });

  it("does not overwrite an edited form when the draft query revalidates", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(detailQueryKey, bundleWithCover(oldCoverPath));
    render(
      <QueryClientProvider client={queryClient}>
        <ProjectDraftEditor
          draftId={draftId}
          project={null}
          publicationReceipt={null}
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(coverImage()).toHaveAttribute("src", `signed:${oldCoverPath}`));
    fireEvent.change(screen.getByDisplayValue("Projet test"), {
      target: { value: "Titre modifié localement" },
    });

    const refreshedBundle = bundleWithCover(oldCoverPath);
    refreshedBundle.draft.title = "Titre actualisé depuis Supabase";
    mocks.loadProjectDraft.mockResolvedValue(refreshedBundle);

    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: detailQueryKey });
    });

    await waitFor(() =>
      expect(queryClient.getQueryData<{ draft: ProjectDraft }>(detailQueryKey)?.draft.title).toBe(
        "Titre actualisé depuis Supabase",
      ),
    );
    expect(screen.getByDisplayValue("Titre modifié localement")).toBeInTheDocument();

    queryClient.clear();
  });
});

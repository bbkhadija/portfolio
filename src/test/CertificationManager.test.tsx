import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  storageFrom: vi.fn(),
  remove: vi.fn(),
  upload: vi.fn(),
  rows: [] as Record<string, unknown>[],
  singleResult: {
    data: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" } as { id: string } | null,
    error: null as Error | null,
  },
}));

vi.mock("@/lib/supabase", () => ({
  requireSupabase: () => ({
    from: mocks.from,
    storage: { from: mocks.storageFrom },
  }),
}));

import { CertificationManager } from "@/components/admin/CertificationManager";

const row = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  title: "Certification de test",
  title_en: null,
  issuer: "Organisme",
  issuer_en: null,
  date_label: "2025",
  date_label_en: null,
  url: null,
  description: null,
  description_en: null,
  document_path: null,
  sort_order: 1,
  published: false,
};

function createQuery() {
  return {
    select: vi.fn().mockReturnThis(),
    order: vi.fn().mockImplementation(() => Promise.resolve({ data: mocks.rows, error: null })),
    update: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    delete: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockImplementation(() => Promise.resolve(mocks.singleResult)),
    single: vi.fn().mockImplementation(() => Promise.resolve(mocks.singleResult)),
  };
}

function renderManager() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CertificationManager />
    </QueryClientProvider>,
  );
}

describe("CertificationManager", () => {
  beforeAll(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  afterAll(() => vi.unstubAllGlobals());

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rows = [row];
    mocks.singleResult = { data: { id: row.id }, error: null };
    mocks.from.mockImplementation(() => createQuery());
    mocks.storageFrom.mockReturnValue({ remove: mocks.remove, upload: mocks.upload });
    mocks.remove.mockResolvedValue({ error: null });
    mocks.upload.mockResolvedValue({ error: null });
  });

  it("edits an existing certification in the existing table", async () => {
    renderManager();

    fireEvent.click(await screen.findByRole("button", { name: "Modifier Certification de test" }));
    const title = screen.getByLabelText("Nom de la certification *");
    fireEvent.change(title, { target: { value: "Titre modifié" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(mocks.from).toHaveBeenCalledWith("certifications"));
    await waitFor(() => {
      const updateCall = mocks.from.mock.results
        .map((result) => result.value.update.mock.calls)
        .flat()
        .find(([payload]) => (payload as Record<string, unknown>)["title"] === "Titre modifié");
      expect(updateCall).toBeDefined();
    });
  });

  it("adds a certification to the existing table", async () => {
    renderManager();

    fireEvent.click(await screen.findByRole("button", { name: "Ajouter" }));
    fireEvent.change(screen.getByLabelText("Nom de la certification *"), {
      target: { value: "Nouvelle certification" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => {
      const insertCalls = mocks.from.mock.results
        .map((result) => result.value.insert.mock.calls)
        .flat();
      expect(insertCalls).toHaveLength(1);
      expect((insertCalls[0]?.[0] as Record<string, unknown>)["title"]).toBe(
        "Nouvelle certification",
      );
      expect((insertCalls[0]?.[0] as Record<string, unknown>)["published"]).toBe(true);
    });
  });

  it("saves a new certification as a draft when selected", async () => {
    renderManager();

    fireEvent.click(await screen.findByRole("button", { name: "Ajouter" }));
    fireEvent.change(screen.getByLabelText("Nom de la certification *"), {
      target: { value: "Certification brouillon" },
    });
    const publicationStatus = await screen.findByLabelText(/Statut de publication/);
    expect(publicationStatus).toHaveValue("published");
    fireEvent.change(publicationStatus, { target: { value: "draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => {
      const insertCalls = mocks.from.mock.results
        .map((result) => result.value.insert.mock.calls)
        .flat();
      expect((insertCalls[0]?.[0] as Record<string, unknown>)["published"]).toBe(false);
    });
  });

  it("requires confirmation before deleting a certification", async () => {
    const documentPath = `certifications/${row.id}.pdf`;
    mocks.rows = [{ ...row, document_path: documentPath }];
    renderManager();

    fireEvent.click(await screen.findByRole("button", { name: "Supprimer Certification de test" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/sera supprimée du portfolio/)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Supprimer" }));

    await waitFor(() => {
      const deleteCalls = mocks.from.mock.results.map((result) => result.value.delete.mock.calls);
      expect(deleteCalls.flat()).toHaveLength(1);
    });
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith([documentPath]));
  });

  it("removes the previous private document only after a replacement is saved", async () => {
    const previousPath = `certifications/${row.id}.pdf`;
    mocks.rows = [{ ...row, document_path: previousPath }];
    renderManager();

    fireEvent.click(await screen.findByRole("button", { name: "Modifier Certification de test" }));
    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
    expect(fileInput).not.toBeNull();
    fireEvent.change(fileInput as HTMLInputElement, {
      target: { files: [new File(["certificate"], "updated.pdf", { type: "application/pdf" })] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith([previousPath]));
  });

  it("keeps the previous document when saving a replacement fails", async () => {
    const previousPath = `certifications/${row.id}.pdf`;
    mocks.rows = [{ ...row, document_path: previousPath }];
    mocks.singleResult = { data: null, error: new Error("Database unavailable") };
    renderManager();

    fireEvent.click(await screen.findByRole("button", { name: "Modifier Certification de test" }));
    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
    expect(fileInput).not.toBeNull();
    fireEvent.change(fileInput as HTMLInputElement, {
      target: { files: [new File(["certificate"], "updated.pdf", { type: "application/pdf" })] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(mocks.remove).toHaveBeenCalledTimes(1));
    const uploadedPath = mocks.upload.mock.calls[0]?.[0] as string;
    expect(mocks.remove).toHaveBeenCalledWith([uploadedPath]);
    expect(mocks.remove).not.toHaveBeenCalledWith([previousPath]);
  });
});

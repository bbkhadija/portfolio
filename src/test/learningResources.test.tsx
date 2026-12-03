import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  storageFrom: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  createSignedUrl: vi.fn(),
  rows: [] as Record<string, unknown>[],
  singleResult: {
    data: { id: "resource-id" } as { id: string } | null,
    error: null as Error | null,
  },
}));

vi.mock("@/lib/supabase", () => ({
  requireSupabase: () => ({
    from: mocks.from,
    storage: { from: mocks.storageFrom },
  }),
}));

import { LearningResourceManager } from "@/components/admin/LearningResourceManager";
import {
  createLearningResourceSignedUrl,
  isLearningResourcePath,
  LEARNING_RESOURCES_BUCKET,
  uploadLearningResourceFile,
  validateExternalResourceUrl,
  validateLearningResourceFile,
} from "@/lib/learning-resources";

function createQuery() {
  const query = {
    select: vi.fn(),
    order: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
    single: vi.fn(),
  };
  query.select.mockReturnValue(query);
  query.insert.mockReturnValue(query);
  query.update.mockReturnValue(query);
  query.delete.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.maybeSingle.mockImplementation(() => Promise.resolve(mocks.singleResult));
  query.single.mockImplementation(() => Promise.resolve(mocks.singleResult));
  let orderCount = 0;
  query.order.mockImplementation(() => {
    orderCount += 1;
    return orderCount === 4 ? Promise.resolve({ data: mocks.rows, error: null }) : query;
  });
  return query;
}

function renderManager() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <LearningResourceManager />
    </QueryClientProvider>,
  );
}

describe("learning resources admin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rows = [];
    mocks.singleResult = { data: { id: "resource-id" }, error: null };
    mocks.from.mockImplementation(() => createQuery());
    mocks.storageFrom.mockReturnValue({
      upload: mocks.upload,
      remove: mocks.remove,
      createSignedUrl: mocks.createSignedUrl,
    });
    mocks.upload.mockResolvedValue({ error: null });
    mocks.remove.mockResolvedValue({ error: null });
    mocks.createSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://example.test/signed-resource" },
      error: null,
    });
  });

  it("accepts only safe external URLs and supported non-empty files", () => {
    expect(validateExternalResourceUrl("https://example.test/course")).toBe(
      "https://example.test/course",
    );
    expect(() => validateExternalResourceUrl("javascript:alert(1)")).toThrow(
      "Le lien doit commencer par http:// ou https://.",
    );
    expect(() =>
      validateLearningResourceFile(
        new File(["x"], "notes.exe", { type: "application/octet-stream" }),
      ),
    ).toThrow("Choisissez un fichier PDF, Office, texte, ZIP ou une image JPG/PNG.");
    expect(isLearningResourcePath("resources/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.pdf")).toBe(true);
    expect(isLearningResourcePath("resources/../private.pdf")).toBe(false);
  });

  it("uploads course files to the private resources bucket and signs them for admin access", async () => {
    const file = new File(["lesson"], "lesson.pdf", { type: "application/pdf" });
    const path = await uploadLearningResourceFile(file);

    expect(path).toMatch(/^resources\/[0-9a-f-]{36}\.pdf$/i);
    expect(mocks.storageFrom).toHaveBeenCalledWith(LEARNING_RESOURCES_BUCKET);
    expect(mocks.upload).toHaveBeenCalledWith(
      path,
      file,
      expect.objectContaining({ upsert: false, contentType: "application/pdf" }),
    );
    await expect(createLearningResourceSignedUrl(path, "lesson.pdf")).resolves.toBe(
      "https://example.test/signed-resource",
    );
    expect(mocks.createSignedUrl).toHaveBeenCalledWith(path, 600, {
      download: "lesson.pdf",
    });
  });

  it("creates an external resource with its module, topic, and skill", async () => {
    renderManager();

    fireEvent.click(await screen.findByRole("button", { name: "Ajouter" }));
    fireEvent.change(screen.getByLabelText("Titre *"), {
      target: { value: "Tutoriel de stratégie" },
    });
    fireEvent.change(screen.getByLabelText("Type de ressource"), {
      target: { value: "link" },
    });
    fireEvent.change(screen.getByLabelText("Module"), { target: { value: "Marketing" } });
    fireEvent.change(screen.getByLabelText("Thématique"), {
      target: { value: "Contenu" },
    });
    fireEvent.change(screen.getByLabelText("Compétence"), {
      target: { value: "Planifier" },
    });
    fireEvent.change(screen.getByLabelText(/Lien externe/), {
      target: { value: "https://video.example.test/lesson" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => {
      const insertCalls = mocks.from.mock.results
        .map((result) => result.value.insert.mock.calls)
        .flat();
      expect(insertCalls).toHaveLength(1);
      expect(insertCalls[0]?.[0]).toMatchObject({
        title: "Tutoriel de stratégie",
        resource_type: "link",
        module: "Marketing",
        topic: "Contenu",
        skill: "Planifier",
        external_url: "https://video.example.test/lesson",
        file_path: null,
      });
    });
  });

  it("uploads a selected course file when saving a file resource", async () => {
    renderManager();

    fireEvent.click(await screen.findByRole("button", { name: "Ajouter" }));
    fireEvent.change(screen.getByLabelText("Titre *"), {
      target: { value: "Support du module" },
    });
    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
    expect(fileInput).not.toBeNull();
    const courseFile = new File(["support"], "support.pdf", { type: "application/pdf" });
    fireEvent.change(fileInput as HTMLInputElement, {
      target: { files: [courseFile] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => {
      const insertCalls = mocks.from.mock.results
        .map((result) => result.value.insert.mock.calls)
        .flat();
      expect(insertCalls[0]?.[0]).toMatchObject({
        title: "Support du module",
        resource_type: "file",
        file_name: "support.pdf",
      });
      expect((insertCalls[0]?.[0] as Record<string, unknown>)["file_path"]).toMatch(
        /^resources\/[0-9a-f-]{36}\.pdf$/i,
      );
    });
    expect(mocks.upload).toHaveBeenCalledWith(
      expect.stringMatching(/^resources\/[0-9a-f-]{36}\.pdf$/i),
      courseFile,
      expect.objectContaining({ upsert: false }),
    );
  });

  it("replaces an existing file only after updating the resource", async () => {
    const oldPath = "resources/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.pdf";
    const resource = {
      id: "resource-id",
      title: "Support du module",
      description: null,
      resource_type: "file",
      module: "Module",
      topic: null,
      skill: null,
      external_url: null,
      file_path: oldPath,
      file_name: "ancien.pdf",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
    };
    mocks.rows = [resource];
    renderManager();

    fireEvent.click(await screen.findByRole("button", { name: "Modifier Support du module" }));
    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
    expect(fileInput).not.toBeNull();
    const replacement = new File(["replacement"], "nouveau.pdf", { type: "application/pdf" });
    fireEvent.change(fileInput as HTMLInputElement, { target: { files: [replacement] } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => {
      expect(mocks.remove).toHaveBeenCalledWith([oldPath]);
      const updates = mocks.from.mock.results
        .map((result) => result.value.update.mock.calls)
        .flat();
      expect(updates[0]?.[0]).toMatchObject({
        file_name: "nouveau.pdf",
        resource_type: "file",
      });
      expect((updates[0]?.[0] as Record<string, unknown>)["file_path"]).toMatch(
        /^resources\/[0-9a-f-]{36}\.pdf$/i,
      );
    });
  });

  it("deletes a resource and its private file", async () => {
    const resource = {
      id: "resource-id",
      title: "Support à supprimer",
      resource_type: "file",
      file_path: "resources/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.pdf",
      file_name: "support.pdf",
      module: "Module",
      topic: null,
      skill: null,
      external_url: null,
      description: null,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
    };
    mocks.rows = [resource];
    renderManager();

    fireEvent.click(await screen.findByRole("button", { name: "Supprimer Support à supprimer" }));
    fireEvent.click(screen.getByRole("button", { name: "Supprimer" }));

    await waitFor(() => {
      expect(mocks.remove).toHaveBeenCalledWith([resource.file_path]);
    });
  });
});

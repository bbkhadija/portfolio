import { beforeEach, describe, expect, it, vi } from "vitest";

const { getUser, from, builder } = vi.hoisted(() => {
  const builder = {
    select: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    maybeSingle: vi.fn(),
    insert: vi.fn(),
    single: vi.fn(),
  };
  return {
    getUser: vi.fn(),
    from: vi.fn(() => builder),
    builder,
  };
});

vi.mock("@/lib/supabase", () => ({
  requireSupabase: () => ({
    auth: { getUser },
    from,
  }),
}));

import { createNewProjectDraft, getOrCreateProjectDraft } from "@/lib/projectDrafts";
import type { Project } from "@/lib/types";

const project = {
  id: "project-1",
  slug: "project",
  title: "Project",
  category: "Design",
  project_type: "academique",
} as Project;

describe("project draft creator ownership", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({
      data: { user: { id: "creator-1" } },
      error: null,
    });
    from.mockReturnValue(builder);
    builder.select.mockReturnValue(builder);
    builder.eq.mockReturnValue(builder);
    builder.order.mockReturnValue(builder);
    builder.limit.mockReturnValue(builder);
    builder.insert.mockReturnValue(builder);
    builder.maybeSingle.mockResolvedValue({ data: null, error: null });
    builder.single.mockResolvedValue({
      data: { id: "draft-1", created_by: "creator-1" },
      error: null,
    });
  });

  it("sets the authenticated creator when initializing a published project draft", async () => {
    await getOrCreateProjectDraft(project);

    expect(builder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        project_id: project.id,
        created_by: "creator-1",
      }),
    );
  });

  it("sets the authenticated creator when creating a new project draft", async () => {
    await createNewProjectDraft();

    expect(builder.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        project_id: null,
        created_by: "creator-1",
      }),
    );
  });

  it("rejects a created row whose server-returned creator differs from the session", async () => {
    builder.single.mockResolvedValue({
      data: { id: "draft-1", created_by: "creator-2" },
      error: null,
    });

    await expect(createNewProjectDraft()).rejects.toThrow(
      "Le créateur de ce brouillon n’est pas confirmé",
    );
  });

  it("does not claim an existing draft with an unconfirmed creator", async () => {
    builder.maybeSingle.mockResolvedValue({
      data: { id: "draft-foreign", created_by: "creator-2" },
      error: null,
    });

    await expect(getOrCreateProjectDraft(project)).rejects.toThrow(
      "Le créateur de ce brouillon n’est pas confirmé",
    );
    expect(builder.insert).not.toHaveBeenCalled();
  });

  it("does not assign a creator to an existing draft whose creator is null", async () => {
    builder.maybeSingle.mockResolvedValue({
      data: { id: "draft-unowned", created_by: null },
      error: null,
    });

    await expect(getOrCreateProjectDraft(project)).rejects.toThrow(
      "Le créateur de ce brouillon n’est pas confirmé",
    );
    expect(builder.insert).not.toHaveBeenCalled();
  });
});

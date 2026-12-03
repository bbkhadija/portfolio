import { requireSupabase } from "./supabase";
import type {
  Project,
  ProjectDraft,
  ProjectDraftContent,
  ProjectDraftImage,
  ProjectDraftImageInsert,
  ProjectDraftPublicationReceipt,
} from "./types";

export type ProjectDraftBundle = {
  draft: ProjectDraft;
  images: ProjectDraftImage[];
};

export type ProjectDraftAssetLease = {
  draft_id: string;
  storage_path: string;
  expires_at: string;
};

function throwIfError(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

async function authenticatedUserId(): Promise<string> {
  const { data, error } = await requireSupabase().auth.getUser();
  throwIfError(error);
  if (!data.user) throw new Error("Connectez-vous pour gérer les brouillons.");
  return data.user.id;
}

function assertDraftCreator(draft: ProjectDraft, userId: string): void {
  if (draft.created_by !== userId) {
    throw new Error(
      "Le créateur de ce brouillon n’est pas confirmé pour le compte connecté. Vérifiez son propriétaire avant de continuer.",
    );
  }
}

function rpcExpiry(data: unknown, action: string): string {
  if (typeof data !== "string" || Number.isNaN(Date.parse(data))) {
    throw new Error(`La réservation du fichier n’a pas renvoyé une expiration valide (${action}).`);
  }
  return data;
}

function isUniqueViolation(error: { code?: string } | null): boolean {
  return error?.code === "23505";
}

function cleanNullable(value: string | null): string | null {
  return value?.trim() ? value.trim() : null;
}

export function normalizeProjectDraftContent(content: ProjectDraftContent): ProjectDraftContent {
  return {
    ...content,
    slug: content.slug.trim(),
    title: content.title.trim(),
    category: content.category.trim(),
    title_en: cleanNullable(content.title_en),
    category_en: cleanNullable(content.category_en),
    short_description: cleanNullable(content.short_description),
    short_description_en: cleanNullable(content.short_description_en),
    period: cleanNullable(content.period),
    period_en: cleanNullable(content.period_en),
    cover_url: cleanNullable(content.cover_url),
    cover_private_path: cleanNullable(content.cover_private_path),
    presentation: cleanNullable(content.presentation),
    presentation_en: cleanNullable(content.presentation_en),
    context: cleanNullable(content.context),
    context_en: cleanNullable(content.context_en),
    problem: cleanNullable(content.problem),
    problem_en: cleanNullable(content.problem_en),
    objectives: cleanNullable(content.objectives),
    objectives_en: cleanNullable(content.objectives_en),
    role: cleanNullable(content.role),
    role_en: cleanNullable(content.role_en),
    approach: cleanNullable(content.approach),
    approach_en: cleanNullable(content.approach_en),
    tools: cleanNullable(content.tools),
    tools_en: cleanNullable(content.tools_en),
    achievements: cleanNullable(content.achievements),
    achievements_en: cleanNullable(content.achievements_en),
    results: cleanNullable(content.results),
    results_en: cleanNullable(content.results_en),
    external_url: cleanNullable(content.external_url),
  };
}

export async function listProjectDrafts(): Promise<ProjectDraft[]> {
  const { data, error } = await requireSupabase()
    .from("project_drafts")
    .select("*")
    .order("updated_at", { ascending: false });
  throwIfError(error);
  return (data ?? []) as ProjectDraft[];
}

export async function loadProjectDraft(draftId: string): Promise<ProjectDraftBundle> {
  const sb = requireSupabase();
  const { data: draft, error: draftError } = await sb
    .from("project_drafts")
    .select("*")
    .eq("id", draftId)
    .single();
  throwIfError(draftError);

  const { data: images, error: imagesError } = await sb
    .from("project_draft_images")
    .select("*")
    .eq("draft_id", draftId)
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  throwIfError(imagesError);

  return {
    draft: draft as ProjectDraft,
    images: (images ?? []) as ProjectDraftImage[],
  };
}

export async function getOrCreateProjectDraft(
  project: Project,
): Promise<{ draft: ProjectDraft; created: boolean }> {
  const sb = requireSupabase();
  const userId = await authenticatedUserId();

  const findExisting = async () => {
    const { data, error } = await sb
      .from("project_drafts")
      .select("*")
      .eq("project_id", project.id)
      .maybeSingle();
    throwIfError(error);
    if (!data) return null;
    const draft = data as ProjectDraft;
    assertDraftCreator(draft, userId);
    return draft;
  };

  const existing = await findExisting();
  if (existing) return { draft: existing, created: false };

  const { data: receipt, error: receiptError } = await sb
    .from("project_publication_receipts")
    .select("draft_id")
    .eq("project_id", project.id)
    .order("published_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  throwIfError(receiptError);
  if (receipt) {
    const { data: publishedDraft, error: publishedDraftError } = await sb
      .from("project_drafts")
      .select("*")
      .eq("id", receipt.draft_id)
      .single();
    throwIfError(publishedDraftError);
    const draft = publishedDraft as ProjectDraft;
    assertDraftCreator(draft, userId);
    return { draft, created: false };
  }

  const { data, error } = await sb
    .from("project_drafts")
    .insert({
      project_id: project.id,
      slug: project.slug,
      title: project.title,
      category: project.category,
      project_type: project.project_type,
      created_by: userId,
    })
    .select("*")
    .single();

  if (error) {
    if (isUniqueViolation(error)) {
      const racedDraft = await findExisting();
      if (racedDraft) return { draft: racedDraft, created: false };
    }
    throw new Error(error.message);
  }

  const draft = data as ProjectDraft;
  assertDraftCreator(draft, userId);
  return { draft, created: true };
}

export async function createNewProjectDraft(): Promise<ProjectDraft> {
  const userId = await authenticatedUserId();
  const slug = `brouillon-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const { data, error } = await requireSupabase()
    .from("project_drafts")
    .insert({
      project_id: null,
      slug,
      title: "Nouveau projet",
      category: "Projet",
      project_type: "academique",
      created_by: userId,
    })
    .select("*")
    .single();
  throwIfError(error);
  const draft = data as ProjectDraft;
  assertDraftCreator(draft, userId);
  return draft;
}

export async function saveProjectDraft(
  draftId: string,
  content: ProjectDraftContent,
): Promise<ProjectDraft> {
  const { data, error } = await requireSupabase()
    .from("project_drafts")
    .update(normalizeProjectDraftContent(content))
    .eq("id", draftId)
    .select("*")
    .single();
  throwIfError(error);
  return data as ProjectDraft;
}

export async function publishProjectDraft(
  draftId: string,
): Promise<ProjectDraftPublicationReceipt> {
  const { data, error } = await requireSupabase().functions.invoke<{
    receipt?: ProjectDraftPublicationReceipt;
    error?: string;
  }>("publish-project-draft", {
    body: { draft_id: draftId },
  });
  if (error) throw new Error(error.message);
  const receipt = data?.receipt;
  if (
    !receipt ||
    receipt.draft_id !== draftId ||
    typeof receipt.request_id !== "string" ||
    typeof receipt.project_id !== "string" ||
    typeof receipt.draft_version !== "number" ||
    typeof receipt.project_slug !== "string" ||
    typeof receipt.published_at !== "string"
  ) {
    throw new Error(data?.error ?? "La publication n’a pas renvoyé de reçu valide.");
  }
  return receipt;
}

export async function setProjectPublished(projectId: string, published: boolean): Promise<void> {
  const { data, error } = await requireSupabase().rpc("set_project_published", {
    p_project_id: projectId,
    p_published: published,
  });
  throwIfError(error);
  if (data !== true) throw new Error("Le statut de publication n’a pas été confirmé.");
}

export async function reserveProjectDraftAssetLease(
  draftId: string,
  storagePath: string,
): Promise<ProjectDraftAssetLease> {
  const { data, error } = await requireSupabase().rpc("reserve_project_draft_asset_lease", {
    p_draft_id: draftId,
    p_storage_path: storagePath,
  });
  throwIfError(error);
  return {
    draft_id: draftId,
    storage_path: storagePath,
    expires_at: rpcExpiry(data, "création"),
  };
}

export async function renewProjectDraftAssetLease(
  lease: Pick<ProjectDraftAssetLease, "draft_id" | "storage_path">,
  signal?: AbortSignal,
): Promise<string> {
  const request = requireSupabase().rpc("renew_project_draft_asset_lease", {
    p_draft_id: lease.draft_id,
    p_storage_path: lease.storage_path,
  });
  const { data, error } = await (signal ? request.abortSignal(signal) : request);
  throwIfError(error);
  return rpcExpiry(data, "renouvellement");
}

export async function releaseProjectDraftAssetLease(
  lease: Pick<ProjectDraftAssetLease, "draft_id" | "storage_path">,
): Promise<void> {
  const { data, error } = await requireSupabase().rpc("release_project_draft_asset_lease", {
    p_draft_id: lease.draft_id,
    p_storage_path: lease.storage_path,
  });
  throwIfError(error);
  if (data !== true) throw new Error("La réservation du fichier n’a pas été libérée.");
}

export async function verifyProjectDraftAssetLease(
  lease: Pick<ProjectDraftAssetLease, "draft_id" | "storage_path">,
): Promise<boolean> {
  const { data, error } = await requireSupabase().rpc("verify_project_draft_asset_lease", {
    p_draft_id: lease.draft_id,
    p_storage_path: lease.storage_path,
  });
  throwIfError(error);
  return data === true;
}

export async function createProjectDraftImage(
  image: ProjectDraftImageInsert,
): Promise<ProjectDraftImage> {
  const { data, error } = await requireSupabase()
    .from("project_draft_images")
    .insert(image)
    .select("*")
    .single();
  throwIfError(error);
  return data as ProjectDraftImage;
}

export async function updateProjectDraftImage(
  imageId: string,
  updates: Pick<ProjectDraftImage, "alt" | "alt_en" | "sort_order">,
): Promise<void> {
  const { data, error } = await requireSupabase()
    .from("project_draft_images")
    .update(updates)
    .eq("id", imageId)
    .select("id")
    .single();
  throwIfError(error);
  if (!data) throw new Error("Aucune image de brouillon n’a été mise à jour.");
}

export async function deleteProjectDraftImage(imageId: string): Promise<void> {
  const { data, error } = await requireSupabase()
    .from("project_draft_images")
    .delete()
    .eq("id", imageId)
    .select("id")
    .single();
  throwIfError(error);
  if (!data) throw new Error("Aucune image de brouillon n’a été supprimée.");
}

export async function deleteProjectDraft(draftId: string): Promise<void> {
  const { data, error } = await requireSupabase()
    .from("project_drafts")
    .delete()
    .eq("id", draftId)
    .select("id")
    .single();
  throwIfError(error);
  if (!data) throw new Error("Aucun brouillon n’a été supprimé.");
}

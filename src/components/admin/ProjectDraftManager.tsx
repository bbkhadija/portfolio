import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { requireSupabase } from "@/lib/supabase";
import {
  createNewProjectDraft,
  getOrCreateProjectDraft,
  listProjectDrafts,
  publishProjectDraft,
  setProjectPublished,
} from "@/lib/projectDrafts";
import type { Project, ProjectDraft, ProjectDraftPublicationReceipt } from "@/lib/types";
import { PROJECT_TYPE_LABELS } from "@/lib/types";
import { primaryBtn } from "./fields";
import { ProjectDraftEditor } from "./ProjectDraftEditor";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Une erreur inattendue est survenue.";
}

export function ProjectDraftManager() {
  const queryClient = useQueryClient();
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const projectsQuery = useQuery({
    queryKey: ["admin", "projects"],
    queryFn: async (): Promise<Project[]> => {
      const { data, error } = await requireSupabase()
        .from("projects")
        .select("*")
        .order("sort_order", { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as Project[];
    },
  });
  const draftsQuery = useQuery({
    queryKey: ["admin", "project-drafts"],
    queryFn: listProjectDrafts,
  });
  const receiptsQuery = useQuery({
    queryKey: ["admin", "project-publication-receipts"],
    queryFn: async (): Promise<ProjectDraftPublicationReceipt[]> => {
      const { data, error } = await requireSupabase()
        .from("project_publication_receipts")
        .select(
          "request_id,draft_id,draft_version,project_id,project_slug,published_by,published_at",
        )
        .order("published_at", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as ProjectDraftPublicationReceipt[];
    },
  });
  const [publishingDraftIds, setPublishingDraftIds] = useState<Set<string>>(new Set());
  const [unpublishingProjectIds, setUnpublishingProjectIds] = useState<Set<string>>(new Set());

  const projects = projectsQuery.data ?? [];
  const drafts = draftsQuery.data ?? [];
  const receipts = receiptsQuery.data ?? [];
  const latestReceiptByDraft = new Map<string, ProjectDraftPublicationReceipt>();
  for (const receipt of receipts) {
    if (!latestReceiptByDraft.has(receipt.draft_id)) {
      latestReceiptByDraft.set(receipt.draft_id, receipt);
    }
  }
  const draftsByProject = new Map<string, ProjectDraft>();
  const newDrafts: ProjectDraft[] = [];
  for (const draft of drafts) {
    const linkedProjectId = draft.project_id ?? latestReceiptByDraft.get(draft.id)?.project_id;
    if (linkedProjectId) draftsByProject.set(linkedProjectId, draft);
    else newDrafts.push(draft);
  }

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "projects"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "project-drafts"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "project-publication-receipts"] }),
      queryClient.invalidateQueries({ queryKey: ["projects"] }),
      queryClient.invalidateQueries({ queryKey: ["project_images"] }),
    ]);
  }

  async function startNewDraft() {
    try {
      const draft = await createNewProjectDraft();
      await refresh();
      setActiveDraftId(draft.id);
    } catch (error) {
      toast.error(`Création du brouillon impossible : ${errorMessage(error)}`);
    }
  }

  async function editProject(project: Project) {
    try {
      const result = await getOrCreateProjectDraft(project);
      if (result.created) {
        toast.success(
          "Brouillon initialisé depuis le projet publié. La version publique reste inchangée.",
        );
      }
      await refresh();
      setActiveDraftId(result.draft.id);
    } catch (error) {
      toast.error(`Ouverture du brouillon impossible : ${errorMessage(error)}`);
    }
  }

  async function publishDraft(draft: ProjectDraft) {
    if (
      !window.confirm(
        `Publier « ${draft.title} » (version ${draft.draft_version}) sur le site public ?`,
      )
    ) {
      return;
    }
    setPublishingDraftIds((current) => new Set(current).add(draft.id));
    try {
      await publishProjectDraft(draft.id);
      await refresh();
      toast.success(`« ${draft.title} » a été publié.`);
    } catch (error) {
      toast.error(`Publication impossible : ${errorMessage(error)}`);
    } finally {
      setPublishingDraftIds((current) => {
        const next = new Set(current);
        next.delete(draft.id);
        return next;
      });
    }
  }

  async function unpublishProject(project: Project) {
    if (
      !window.confirm(`Dépublier « ${project.title} » ? Le projet et ses images seront conservés.`)
    ) {
      return;
    }
    setUnpublishingProjectIds((current) => new Set(current).add(project.id));
    try {
      await setProjectPublished(project.id, false);
      await refresh();
      toast.success(`« ${project.title} » n’est plus visible sur le site public.`);
    } catch (error) {
      toast.error(`Dépublication impossible : ${errorMessage(error)}`);
    } finally {
      setUnpublishingProjectIds((current) => {
        const next = new Set(current);
        next.delete(project.id);
        return next;
      });
    }
  }

  const loading = projectsQuery.isLoading || draftsQuery.isLoading || receiptsQuery.isLoading;
  const error = projectsQuery.error ?? draftsQuery.error ?? receiptsQuery.error;

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl">Projets</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Les modifications enregistrées ici restent dans les brouillons.
          </p>
        </div>
        <button type="button" className={primaryBtn} onClick={() => void startNewDraft()}>
          Nouveau brouillon
        </button>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Chargement des projets…</p>}
      {error && <p className="mb-4 text-sm text-destructive">{error.message}</p>}

      {!loading && projects.length === 0 && newDrafts.length === 0 && (
        <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Aucun projet trouvé.
        </p>
      )}

      <div className="space-y-8">
        {projects.length > 0 && (
          <section>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Projets existants
            </h2>
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {projects.map((project) => {
                const draft = draftsByProject.get(project.id);
                const receipt = draft ? latestReceiptByDraft.get(draft.id) : null;
                const status = project.published
                  ? draft && receipt?.draft_version !== draft.draft_version
                    ? "Modifications en attente"
                    : "Publié"
                  : "Brouillon";
                return (
                  <li
                    key={project.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{project.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {PROJECT_TYPE_LABELS[project.project_type]} · {status}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted"
                        onClick={() => void editProject(project)}
                      >
                        {draft ? "Modifier le brouillon" : "Préparer un brouillon"}
                      </button>
                      {draft && (
                        <button
                          type="button"
                          className={primaryBtn}
                          disabled={publishingDraftIds.has(draft.id)}
                          onClick={() => void publishDraft(draft)}
                        >
                          {publishingDraftIds.has(draft.id) ? "Publication…" : "Publier"}
                        </button>
                      )}
                      {project.published && (
                        <button
                          type="button"
                          className="rounded-md border border-border px-3 py-2 text-sm text-destructive hover:bg-destructive/10"
                          disabled={unpublishingProjectIds.has(project.id)}
                          onClick={() => void unpublishProject(project)}
                        >
                          {unpublishingProjectIds.has(project.id) ? "Dépublication…" : "Dépublier"}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {newDrafts.length > 0 && (
          <section>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Nouveaux brouillons
            </h2>
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {newDrafts.map((draft) => (
                <li
                  key={draft.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{draft.title || "Nouveau projet"}</p>
                    <p className="text-xs text-muted-foreground">
                      Brouillon · Version {draft.draft_version}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted"
                      onClick={() => setActiveDraftId(draft.id)}
                    >
                      Modifier le brouillon
                    </button>
                    <button
                      type="button"
                      className={primaryBtn}
                      disabled={publishingDraftIds.has(draft.id)}
                      onClick={() => void publishDraft(draft)}
                    >
                      {publishingDraftIds.has(draft.id) ? "Publication…" : "Publier"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <Dialog
        open={activeDraftId !== null}
        onOpenChange={(open) => !open && setActiveDraftId(null)}
      >
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Modifier un brouillon de projet</DialogTitle>
          </DialogHeader>
          {activeDraftId && (
            <ProjectDraftEditor
              key={activeDraftId}
              draftId={activeDraftId}
              project={
                projects.find((item) => {
                  const draft = drafts.find((candidate) => candidate.id === activeDraftId);
                  return (
                    draft &&
                    (draft.project_id === item.id ||
                      latestReceiptByDraft.get(draft.id)?.project_id === item.id)
                  );
                }) ?? null
              }
              publicationReceipt={
                drafts.find((draft) => draft.id === activeDraftId)
                  ? (latestReceiptByDraft.get(activeDraftId) ?? null)
                  : null
              }
              onClose={() => setActiveDraftId(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

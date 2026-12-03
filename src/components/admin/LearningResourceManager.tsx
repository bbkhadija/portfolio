import { useState, type ChangeEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  Download,
  ExternalLink,
  FileUp,
  Link2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, inputCls, primaryBtn } from "@/components/admin/fields";
import { requireSupabase } from "@/lib/supabase";
import type { LearningResource, LearningResourceType } from "@/lib/types";
import {
  createLearningResourceSignedUrl,
  removeLearningResourceFile,
  uploadLearningResourceFile,
  validateExternalResourceUrl,
  validateLearningResourceFile,
} from "@/lib/learning-resources";

const TABLE = "learning_resources";
const RESOURCE_FILE_ACCEPT =
  ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.md,.zip,.jpg,.jpeg,.png,application/pdf";

type LearningResourceDraft = Partial<LearningResource>;

function openDocumentTab(): Window | null {
  const tab = window.open("about:blank", "_blank");
  if (tab) tab.opener = null;
  return tab;
}

function resourceKindLabel(type: LearningResourceType): string {
  return type === "file" ? "Fichier de cours" : "Lien externe";
}

export function LearningResourceManager() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<LearningResourceDraft | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [toDelete, setToDelete] = useState<LearningResource | null>(null);
  const [busy, setBusy] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const queryKey = ["admin", TABLE];
  const {
    data: resources = [],
    isLoading,
    error,
  } = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from(TABLE)
        .select(
          "id,title,description,resource_type,module,topic,skill,external_url,file_path,file_name,created_at,updated_at",
        )
        .order("module", { ascending: true })
        .order("topic", { ascending: true })
        .order("skill", { ascending: true })
        .order("title", { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as LearningResource[];
    },
  });

  function refresh() {
    void queryClient.invalidateQueries({ queryKey });
  }

  function closeEditor() {
    setEditing(null);
    setSelectedFile(null);
  }

  function startEditing(resource: LearningResourceDraft) {
    setEditing(resource);
    setSelectedFile(null);
  }

  function changeField<K extends keyof LearningResourceDraft>(
    key: K,
    value: LearningResourceDraft[K],
  ) {
    setEditing((current) => (current ? { ...current, [key]: value } : current));
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    try {
      validateLearningResourceFile(file);
      setSelectedFile(file);
    } catch (validationError) {
      toast.error(
        validationError instanceof Error
          ? validationError.message
          : "Le format du fichier n’est pas accepté.",
      );
    }
  }

  async function saveResource() {
    if (!editing) return;
    const title = String(editing.title ?? "").trim();
    const type = editing.resource_type;
    if (!title) {
      toast.error("Le titre de la ressource est obligatoire.");
      return;
    }
    if (type !== "file" && type !== "link") {
      toast.error("Choisissez le type de ressource.");
      return;
    }

    let externalUrl: string | null = null;
    if (type === "link") {
      try {
        externalUrl = validateExternalResourceUrl(String(editing.external_url ?? "").trim());
      } catch (validationError) {
        toast.error(
          validationError instanceof Error
            ? validationError.message
            : "Le lien externe est invalide.",
        );
        return;
      }
    } else if (!selectedFile && !editing.file_path) {
      toast.error("Ajoutez un fichier pédagogique.");
      return;
    }

    setBusy(true);
    let uploadedPath: string | null = null;
    let saved = false;
    let oldFileCleanupFailed = false;
    const previousPath = editing.file_path ?? null;
    try {
      if (type === "file" && selectedFile) {
        uploadedPath = await uploadLearningResourceFile(selectedFile);
      }

      const filePath = type === "file" ? (uploadedPath ?? previousPath) : null;
      const payload = {
        title,
        description: String(editing.description ?? "").trim() || null,
        resource_type: type,
        module: String(editing.module ?? "").trim() || null,
        topic: String(editing.topic ?? "").trim() || null,
        skill: String(editing.skill ?? "").trim() || null,
        external_url: externalUrl,
        file_path: filePath,
        file_name: type === "file" ? (selectedFile?.name ?? editing.file_name ?? null) : null,
      };

      const sb = requireSupabase();
      if (editing.id) {
        const { data, error } = await sb
          .from(TABLE)
          .update(payload)
          .eq("id", editing.id)
          .select("id")
          .maybeSingle();
        if (error) throw new Error(error.message);
        if (!data) throw new Error("La ressource n’a pas été enregistrée.");
      } else {
        const { data, error } = await sb.from(TABLE).insert(payload).select("id").single();
        if (error) throw new Error(error.message);
        if (!data) throw new Error("La ressource n’a pas été enregistrée.");
      }
      saved = true;

      if (previousPath && previousPath !== filePath) {
        try {
          await removeLearningResourceFile(previousPath);
        } catch (cleanupError) {
          console.error("Impossible de supprimer l’ancien fichier pédagogique.", cleanupError);
          oldFileCleanupFailed = true;
        }
      }

      closeEditor();
      refresh();
      if (oldFileCleanupFailed) {
        toast.error(
          "La ressource est enregistrée, mais l’ancien fichier n’a pas pu être supprimé.",
        );
      } else {
        toast.success("Ressource enregistrée.");
      }
    } catch (saveError) {
      if (uploadedPath && !saved) {
        try {
          await removeLearningResourceFile(uploadedPath);
        } catch (cleanupError) {
          console.error("Impossible de nettoyer le fichier après échec.", cleanupError);
          toast.error("Le fichier téléversé n’a pas pu être nettoyé après l’échec.");
        }
      }
      toast.error(
        `Enregistrement impossible : ${saveError instanceof Error ? saveError.message : "Erreur inattendue."}`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function deleteResource() {
    if (!toDelete) return;
    setBusy(true);
    try {
      const { data, error } = await requireSupabase()
        .from(TABLE)
        .delete()
        .eq("id", toDelete.id)
        .select("id")
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error("La ressource n’a pas été supprimée.");
      const deletedResource = toDelete;
      setToDelete(null);
      refresh();
      if (deletedResource.file_path) {
        try {
          await removeLearningResourceFile(deletedResource.file_path);
        } catch (cleanupError) {
          console.error("Impossible de supprimer le fichier pédagogique.", cleanupError);
          toast.error("La ressource est supprimée, mais son fichier n’a pas pu être supprimé.");
          return;
        }
      }
      toast.success("Ressource supprimée.");
    } catch (deleteError) {
      toast.error(
        `Suppression impossible : ${deleteError instanceof Error ? deleteError.message : "Erreur inattendue."}`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function openFile(resource: LearningResource, download: boolean) {
    if (!resource.file_path || openingId) return;
    const tab = openDocumentTab();
    if (!tab) {
      toast.error("Autorisez les fenêtres contextuelles pour ouvrir le fichier.");
      return;
    }
    setOpeningId(resource.id);
    try {
      const url = await createLearningResourceSignedUrl(
        resource.file_path,
        download ? resource.file_name : null,
      );
      tab.location.replace(url);
    } catch (openError) {
      tab.close();
      toast.error(
        `Ouverture impossible : ${openError instanceof Error ? openError.message : "Erreur inattendue."}`,
      );
    } finally {
      setOpeningId(null);
    }
  }

  return (
    <div>
      <div className="mb-8 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <div>
          <h1 className="font-display text-4xl">Cours et ressources</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Gérez vos supports de cours et ressources pédagogiques.
          </p>
        </div>
        <button
          type="button"
          className={primaryBtn}
          onClick={() =>
            startEditing({
              title: "",
              description: "",
              resource_type: "file",
              module: "",
              topic: "",
              skill: "",
              external_url: "",
              file_path: null,
              file_name: null,
            })
          }
        >
          <Plus className="h-4 w-4" />
          Ajouter
        </button>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Chargement des ressources…</p>}
      {error && <p className="text-sm text-destructive">{error.message}</p>}
      {!isLoading && !error && resources.length === 0 && (
        <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Aucune ressource pour le moment. Ajoutez un fichier de cours ou un lien externe.
        </p>
      )}

      <ul className="grid gap-4 md:grid-cols-2">
        {resources.map((resource) => (
          <li key={resource.id} className="rounded-lg border border-border bg-card p-5">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-muted text-accent">
                {resource.resource_type === "file" ? (
                  <BookOpen className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Link2 className="h-5 w-5" aria-hidden="true" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="break-words font-semibold">{resource.title}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {resourceKindLabel(resource.resource_type)}
                  {resource.file_name ? ` · ${resource.file_name}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  aria-label={`Modifier ${resource.title}`}
                  className="rounded p-2 hover:bg-muted"
                  onClick={() => startEditing(resource)}
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={`Supprimer ${resource.title}`}
                  className="rounded p-2 text-destructive hover:bg-destructive/10"
                  onClick={() => setToDelete(resource)}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {(resource.module || resource.topic || resource.skill) && (
              <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
                {resource.module && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Module</dt>
                    <dd className="break-words">{resource.module}</dd>
                  </div>
                )}
                {resource.topic && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Thématique</dt>
                    <dd className="break-words">{resource.topic}</dd>
                  </div>
                )}
                {resource.skill && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Compétence</dt>
                    <dd className="break-words">{resource.skill}</dd>
                  </div>
                )}
              </dl>
            )}
            {resource.description && (
              <p className="mt-4 whitespace-pre-line text-sm text-muted-foreground">
                {resource.description}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-3 text-sm">
              {resource.resource_type === "link" && resource.external_url && (
                <a
                  href={resource.external_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-accent hover:underline"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  Ouvrir le lien
                </a>
              )}
              {resource.resource_type === "file" && resource.file_path && (
                <>
                  <button
                    type="button"
                    disabled={openingId !== null}
                    onClick={() => void openFile(resource, false)}
                    className="inline-flex items-center gap-1 text-accent hover:underline disabled:opacity-60"
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    Consulter
                  </button>
                  <button
                    type="button"
                    disabled={openingId !== null}
                    onClick={() => void openFile(resource, true)}
                    className="inline-flex items-center gap-1 text-accent hover:underline disabled:opacity-60"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Télécharger
                  </button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && closeEditor()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? "Modifier la ressource" : "Ajouter une ressource"}
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void saveResource();
              }}
            >
              <Field label="Titre *">
                <input
                  required
                  className={inputCls}
                  value={String(editing.title ?? "")}
                  onChange={(event) => changeField("title", event.target.value)}
                />
              </Field>
              <Field label="Type de ressource">
                <select
                  className={inputCls}
                  value={editing.resource_type ?? "file"}
                  onChange={(event) =>
                    changeField("resource_type", event.target.value as LearningResourceType)
                  }
                >
                  <option value="file">Fichier de cours</option>
                  <option value="link">Lien externe</option>
                </select>
              </Field>
              <Field label="Module">
                <input
                  className={inputCls}
                  value={String(editing.module ?? "")}
                  onChange={(event) => changeField("module", event.target.value)}
                  placeholder="Ex. Introduction au marketing digital"
                />
              </Field>
              <Field label="Thématique">
                <input
                  className={inputCls}
                  value={String(editing.topic ?? "")}
                  onChange={(event) => changeField("topic", event.target.value)}
                  placeholder="Ex. Stratégie de contenu"
                />
              </Field>
              <Field label="Compétence">
                <input
                  className={inputCls}
                  value={String(editing.skill ?? "")}
                  onChange={(event) => changeField("skill", event.target.value)}
                  placeholder="Ex. Planifier une ligne éditoriale"
                />
              </Field>
              <Field label="Description">
                <textarea
                  rows={3}
                  className={inputCls}
                  value={String(editing.description ?? "")}
                  onChange={(event) => changeField("description", event.target.value)}
                />
              </Field>

              {editing.resource_type === "link" ? (
                <Field label="Lien externe *" hint="YouTube, article, tutoriel ou plateforme">
                  <input
                    type="url"
                    required
                    className={inputCls}
                    value={String(editing.external_url ?? "")}
                    onChange={(event) => changeField("external_url", event.target.value)}
                    placeholder="https://"
                  />
                </Field>
              ) : (
                <Field
                  label="Support de cours"
                  hint="PDF, Office, texte, ZIP ou JPG/PNG · 50 Mo max"
                >
                  {editing.file_path && (
                    <p className="mb-2 text-sm text-muted-foreground">
                      Fichier actuel : {editing.file_name || "Support enregistré"}
                    </p>
                  )}
                  {selectedFile && (
                    <p className="mb-2 text-sm text-muted-foreground">
                      Nouveau fichier : {selectedFile.name}
                      <button
                        type="button"
                        onClick={() => setSelectedFile(null)}
                        className="ml-2 text-accent hover:underline"
                      >
                        Retirer
                      </button>
                    </p>
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-muted">
                    <FileUp className="h-4 w-4" aria-hidden="true" />
                    {editing.file_path ? "Choisir un nouveau fichier" : "Ajouter un fichier"}
                    <input
                      type="file"
                      accept={RESOURCE_FILE_ACCEPT}
                      className="sr-only"
                      onChange={handleFileChange}
                    />
                  </label>
                </Field>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeEditor}
                  className="rounded-md px-4 py-2.5 text-sm hover:bg-muted"
                >
                  Annuler
                </button>
                <button type="submit" disabled={busy} className={primaryBtn}>
                  {busy ? "Enregistrement…" : "Enregistrer"}
                </button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette ressource ?</AlertDialogTitle>
            <AlertDialogDescription>
              « {toDelete?.title} » sera supprimée définitivement, ainsi que son fichier associé.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                void deleteResource();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busy ? "Suppression…" : "Supprimer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

import { useState, type ChangeEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Download,
  ExternalLink,
  FileUp,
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
import { Switch } from "@/components/ui/switch";
import { Field, inputCls, primaryBtn } from "@/components/admin/fields";
import { requireSupabase } from "@/lib/supabase";
import type { Certification } from "@/lib/types";
import {
  CERTIFICATION_DOCUMENTS_BUCKET,
  createAdminCertificationDocumentUrl,
  uploadCertificationDocument,
  validateCertificationDocument,
} from "@/lib/certification-documents";
import { removeFile } from "@/lib/storage";

type CertificationDraft = Partial<Certification>;

const CERTIFICATION_FIELDS = [
  "title",
  "title_en",
  "issuer",
  "issuer_en",
  "date_label",
  "date_label_en",
  "url",
  "description",
  "description_en",
] as const;

function openDocumentTab(): Window | null {
  const tab = window.open("about:blank", "_blank");
  if (tab) tab.opener = null;
  return tab;
}

export function CertificationManager() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<CertificationDraft | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [removeDocument, setRemoveDocument] = useState(false);
  const [toDelete, setToDelete] = useState<Certification | null>(null);
  const [busy, setBusy] = useState(false);
  const [documentBusy, setDocumentBusy] = useState(false);
  const queryKey = ["admin", "certifications"];
  const {
    data: rows = [],
    isLoading,
    error,
  } = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from("certifications")
        .select("*")
        .order("sort_order", { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as Certification[];
    },
  });

  function refresh() {
    void queryClient.invalidateQueries({ queryKey });
    void queryClient.invalidateQueries({ queryKey: ["certifications"] });
    void queryClient.invalidateQueries({ queryKey: ["admin", "stats"] });
  }

  function closeEditor() {
    setEditing(null);
    setSelectedFile(null);
    setRemoveDocument(false);
  }

  function startEditing(row: CertificationDraft) {
    setEditing(row);
    setSelectedFile(null);
    setRemoveDocument(false);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    try {
      validateCertificationDocument(file);
      setSelectedFile(file);
      setRemoveDocument(false);
    } catch (validationError) {
      toast.error(
        validationError instanceof Error
          ? validationError.message
          : "Le format du document n’est pas accepté.",
      );
    }
  }

  async function saveCertification() {
    if (!editing) return;
    if (!String(editing.title ?? "").trim()) {
      toast.error("Le nom de la certification est obligatoire.");
      return;
    }
    if (editing.url) {
      try {
        const url = new URL(editing.url);
        if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error();
      } catch {
        toast.error("Le lien de vérification doit commencer par http:// ou https://.");
        return;
      }
    }

    setBusy(true);
    let uploadedPath: string | null = null;
    let saved = false;
    let oldDocumentCleanupFailed = false;
    const previousPath = editing.document_path ?? null;
    try {
      if (selectedFile) uploadedPath = await uploadCertificationDocument(selectedFile);
      const documentPath = uploadedPath ?? (removeDocument ? null : previousPath);
      const payload: Record<string, unknown> = {
        published: editing.published ?? true,
        document_path: documentPath,
        sort_order: editing.sort_order ?? (rows.at(-1)?.sort_order ?? 0) + 1,
      };
      for (const key of CERTIFICATION_FIELDS) {
        const value = editing[key];
        payload[key] = typeof value === "string" && value.trim() ? value.trim() : null;
      }

      const sb = requireSupabase();
      if (editing.id) {
        const { data, error } = await sb
          .from("certifications")
          .update(payload)
          .eq("id", editing.id)
          .select("id")
          .maybeSingle();
        if (error) throw new Error(error.message);
        if (!data) throw new Error("La certification n’a pas été enregistrée.");
      } else {
        const { data, error } = await sb
          .from("certifications")
          .insert(payload)
          .select("id")
          .single();
        if (error) throw new Error(error.message);
        if (!data) throw new Error("La certification n’a pas été enregistrée.");
      }
      saved = true;

      if (previousPath && previousPath !== documentPath) {
        try {
          await removeFile(CERTIFICATION_DOCUMENTS_BUCKET, previousPath);
        } catch (cleanupError) {
          console.error(
            "Impossible de supprimer l’ancien document de certification.",
            cleanupError,
          );
          oldDocumentCleanupFailed = true;
        }
      }
      if (oldDocumentCleanupFailed) {
        toast.error(
          "La certification est enregistrée, mais l’ancien document privé n’a pas pu être supprimé.",
        );
      } else {
        toast.success("Certification enregistrée.");
      }
      closeEditor();
      refresh();
    } catch (saveError) {
      if (uploadedPath && !saved) {
        try {
          await removeFile(CERTIFICATION_DOCUMENTS_BUCKET, uploadedPath);
        } catch (cleanupError) {
          console.error("Impossible de nettoyer le nouveau document après échec.", cleanupError);
          toast.error("Le document téléversé est resté privé, mais n’a pas pu être nettoyé.");
        }
      }
      toast.error(
        `Enregistrement impossible : ${saveError instanceof Error ? saveError.message : "Erreur inattendue."}`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function deleteCertification(row: Certification) {
    setBusy(true);
    let documentCleanupFailed = false;
    try {
      const { data, error } = await requireSupabase()
        .from("certifications")
        .delete()
        .eq("id", row.id)
        .select("id")
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error("La certification n’a pas été supprimée.");
      setToDelete(null);
      refresh();
      if (row.document_path) {
        try {
          await removeFile(CERTIFICATION_DOCUMENTS_BUCKET, row.document_path);
        } catch (cleanupError) {
          console.error(
            "Impossible de supprimer le document privé de certification.",
            cleanupError,
          );
          documentCleanupFailed = true;
        }
      }
      if (documentCleanupFailed) {
        toast.error(
          "La certification a été supprimée, mais son document privé n’a pas pu être supprimé.",
        );
      } else {
        toast.success("Certification supprimée.");
      }
    } catch (deleteError) {
      toast.error(
        `Suppression impossible : ${deleteError instanceof Error ? deleteError.message : "Erreur inattendue."}`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function openAdminDocument(row: Certification, download: boolean) {
    if (!row.document_path || documentBusy) return;
    const tab = openDocumentTab();
    if (!tab) {
      toast.error("Autorisez les fenêtres contextuelles pour ouvrir l’attestation.");
      return;
    }
    setDocumentBusy(true);
    try {
      const url = await createAdminCertificationDocumentUrl(row.document_path, row.id, download);
      tab.location.replace(url);
    } catch (openError) {
      tab.close();
      toast.error(
        `Ouverture impossible : ${openError instanceof Error ? openError.message : "Erreur inattendue."}`,
      );
    } finally {
      setDocumentBusy(false);
    }
  }

  async function move(row: Certification, direction: -1 | 1) {
    const index = rows.findIndex((item) => item.id === row.id);
    const other = rows[index + direction];
    if (!other) return;
    try {
      const sb = requireSupabase();
      const updates = [
        { id: row.id, sort_order: other.sort_order },
        { id: other.id, sort_order: row.sort_order },
      ];
      for (const update of updates) {
        const { error } = await sb
          .from("certifications")
          .update({ sort_order: update.sort_order })
          .eq("id", update.id);
        if (error) throw new Error(error.message);
      }
      refresh();
    } catch (moveError) {
      toast.error(
        `Réorganisation impossible : ${moveError instanceof Error ? moveError.message : "Erreur inattendue."}`,
      );
    }
  }

  return (
    <div>
      <div className="mb-8 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <h1 className="truncate font-display text-4xl">Certifications</h1>
        <button
          type="button"
          className={primaryBtn}
          onClick={() =>
            startEditing({
              published: true,
              document_path: null,
              title: "",
              issuer: "",
              date_label: "",
              description: "",
              url: "",
            })
          }
        >
          <Plus className="h-4 w-4" />
          Ajouter
        </button>
      </div>
      {isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {error && <p className="text-sm text-destructive">{error.message}</p>}
      {!isLoading && rows.length === 0 && (
        <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Aucune certification pour le moment. Cliquez sur « Ajouter ».
        </p>
      )}
      <ul className="divide-y divide-border rounded-lg border border-border bg-card">
        {rows.map((row, index) => (
          <li
            key={row.id}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3"
          >
            <div className="min-w-0">
              <p className="truncate font-medium">{row.title}</p>
              {!row.published && (
                <p className="text-xs text-muted-foreground">Masquée du portfolio</p>
              )}
              {row.document_path && (
                <p className="text-xs text-muted-foreground">Attestation jointe</p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Switch
                checked={row.published}
                aria-label={`Afficher ${row.title} sur le site`}
                onCheckedChange={async (published) => {
                  try {
                    const { error } = await requireSupabase()
                      .from("certifications")
                      .update({ published })
                      .eq("id", row.id);
                    if (error) throw new Error(error.message);
                    refresh();
                  } catch (visibilityError) {
                    toast.error(
                      `Modification impossible : ${visibilityError instanceof Error ? visibilityError.message : "Erreur inattendue."}`,
                    );
                  }
                }}
              />
              {row.document_path && (
                <>
                  <button
                    type="button"
                    aria-label={`Consulter l’attestation de ${row.title}`}
                    disabled={documentBusy}
                    onClick={() => void openAdminDocument(row, false)}
                    className="rounded p-2 hover:bg-muted disabled:opacity-30"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Télécharger l’attestation de ${row.title}`}
                    disabled={documentBusy}
                    onClick={() => void openAdminDocument(row, true)}
                    className="rounded p-2 hover:bg-muted disabled:opacity-30"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                </>
              )}
              <button
                type="button"
                aria-label={`Monter ${row.title}`}
                disabled={index === 0}
                onClick={() => void move(row, -1)}
                className="rounded p-2 hover:bg-muted disabled:opacity-30"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={`Descendre ${row.title}`}
                disabled={index === rows.length - 1}
                onClick={() => void move(row, 1)}
                className="rounded p-2 hover:bg-muted disabled:opacity-30"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={`Modifier ${row.title}`}
                onClick={() => startEditing(row)}
                className="rounded p-2 hover:bg-muted"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={`Supprimer ${row.title}`}
                onClick={() => setToDelete(row)}
                className="rounded p-2 text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && closeEditor()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? "Modifier la certification" : "Ajouter une certification"}
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void saveCertification();
              }}
            >
              <Field
                label="Statut de publication"
                hint="Un brouillon reste masqué sur le portfolio."
              >
                <select
                  className={inputCls}
                  value={(editing.published ?? true) ? "published" : "draft"}
                  onChange={(event) =>
                    setEditing({ ...editing, published: event.target.value === "published" })
                  }
                >
                  <option value="published">Publié — visible sur le portfolio</option>
                  <option value="draft">Brouillon — masqué du portfolio</option>
                </select>
              </Field>
              <Field label="Nom de la certification *">
                <input
                  required
                  className={inputCls}
                  value={String(editing.title ?? "")}
                  onChange={(event) => setEditing({ ...editing, title: event.target.value })}
                />
              </Field>
              <Field label="Nom (anglais)">
                <input
                  className={inputCls}
                  value={String(editing.title_en ?? "")}
                  onChange={(event) => setEditing({ ...editing, title_en: event.target.value })}
                />
              </Field>
              <Field label="Organisme émetteur">
                <input
                  className={inputCls}
                  value={String(editing.issuer ?? "")}
                  onChange={(event) => setEditing({ ...editing, issuer: event.target.value })}
                />
              </Field>
              <Field label="Organisme émetteur (anglais)">
                <input
                  className={inputCls}
                  value={String(editing.issuer_en ?? "")}
                  onChange={(event) => setEditing({ ...editing, issuer_en: event.target.value })}
                />
              </Field>
              <Field label="Date d’obtention">
                <input
                  className={inputCls}
                  value={String(editing.date_label ?? "")}
                  onChange={(event) => setEditing({ ...editing, date_label: event.target.value })}
                />
              </Field>
              <Field label="Date d’obtention (anglais)">
                <input
                  className={inputCls}
                  value={String(editing.date_label_en ?? "")}
                  onChange={(event) =>
                    setEditing({ ...editing, date_label_en: event.target.value })
                  }
                />
              </Field>
              <Field label="Lien de vérification">
                <input
                  type="url"
                  className={inputCls}
                  value={String(editing.url ?? "")}
                  onChange={(event) => setEditing({ ...editing, url: event.target.value })}
                />
              </Field>
              <Field label="Description">
                <textarea
                  rows={4}
                  className={inputCls}
                  value={String(editing.description ?? "")}
                  onChange={(event) => setEditing({ ...editing, description: event.target.value })}
                />
              </Field>
              <Field label="Description (anglais)">
                <textarea
                  rows={4}
                  className={inputCls}
                  value={String(editing.description_en ?? "")}
                  onChange={(event) =>
                    setEditing({ ...editing, description_en: event.target.value })
                  }
                />
              </Field>
              <Field label="Attestation ou certificat" hint="PDF, JPG, JPEG ou PNG · 10 Mo maximum">
                {editing.document_path && !removeDocument && (
                  <div className="mb-3 flex flex-wrap gap-3 text-sm">
                    <button
                      type="button"
                      disabled={documentBusy}
                      onClick={() => {
                        const row = rows.find((item) => item.id === editing.id);
                        if (row) void openAdminDocument(row, false);
                      }}
                      className="inline-flex items-center gap-1 text-accent hover:underline"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Consulter le document actuel
                    </button>
                    <button
                      type="button"
                      disabled={documentBusy}
                      onClick={() => {
                        const row = rows.find((item) => item.id === editing.id);
                        if (row) void openAdminDocument(row, true);
                      }}
                      className="inline-flex items-center gap-1 text-accent hover:underline"
                    >
                      <Download className="h-4 w-4" />
                      Télécharger
                    </button>
                    <button
                      type="button"
                      onClick={() => setRemoveDocument(true)}
                      className="text-destructive hover:underline"
                    >
                      Retirer le document
                    </button>
                  </div>
                )}
                {removeDocument && (
                  <p className="mb-3 text-sm text-muted-foreground">
                    Le document sera retiré après l’enregistrement.
                    <button
                      type="button"
                      onClick={() => setRemoveDocument(false)}
                      className="ml-2 text-accent hover:underline"
                    >
                      Annuler
                    </button>
                  </p>
                )}
                {selectedFile && (
                  <p className="mb-3 text-sm text-muted-foreground">
                    Nouveau document sélectionné : {selectedFile.name}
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
                  <FileUp className="h-4 w-4" />
                  {editing.document_path ? "Choisir un nouveau document" : "Ajouter un document"}
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    className="sr-only"
                    onChange={handleFileChange}
                  />
                </label>
              </Field>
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
            <AlertDialogTitle>Supprimer définitivement ?</AlertDialogTitle>
            <AlertDialogDescription>
              « {toDelete?.title} » sera supprimée du portfolio. Cette action est irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                if (toDelete) void deleteCertification(toDelete);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

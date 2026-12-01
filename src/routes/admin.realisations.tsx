import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ImagePlus, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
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
import { IMAGES_BUCKET, removeFile, uploadFile } from "@/lib/storage";
import { requireSupabase } from "@/lib/supabase";
import type { AchievementCategory, PortfolioAchievement } from "@/lib/types";
import { AdminTitle, Field, inputCls, primaryBtn } from "@/components/admin/fields";

export const Route = createFileRoute("/admin/realisations")({ component: AchievementsAdmin });

const TABLE = "portfolio_achievements";
const ADMIN_QUERY_KEY = ["admin", TABLE];
const PUBLIC_QUERY_KEY = ["portfolio_achievements"];
const CATEGORIES: AchievementCategory[] = ["Affiche", "Logo"];
const ORIGINAL_LOCAL_IMAGES = new Set([
  ...Array.from({ length: 9 }, (_, index) => `/images/affiche/imgAffiche${index + 1}.jpg`),
  "/images/logo/imglogo1.png",
  "/images/logo/imglogo2.png",
  "/images/logo/Iimglogo3.png",
  "/images/logo/imglogo4.png",
  "/images/logo/imglogo5.png",
  "/images/logo/imglogo6.png",
]);

type AchievementDraft = {
  id?: string;
  title: string;
  title_en?: string | null;
  category: AchievementCategory;
  image_url: string;
  storage_path: string | null;
  alt: string;
  alt_en?: string | null;
  sort_order: number;
  published: boolean;
};

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Erreur inconnue.";
}

function AchievementsAdmin() {
  const qc = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<AchievementDraft | null>(null);
  const [originalStoragePath, setOriginalStoragePath] = useState<string | null>(null);
  const [newUploadPath, setNewUploadPath] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [toDelete, setToDelete] = useState<PortfolioAchievement | null>(null);

  const {
    data: rows = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ADMIN_QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from(TABLE)
        .select("*")
        .order("category", { ascending: true })
        .order("sort_order", { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as PortfolioAchievement[];
    },
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ADMIN_QUERY_KEY });
    void qc.invalidateQueries({ queryKey: PUBLIC_QUERY_KEY });
  };

  const save = useMutation({
    mutationFn: async (value: AchievementDraft) => {
      const payload = {
        title: value.title.trim(),
        title_en: value.title_en?.trim() || null,
        category: value.category,
        image_url: value.image_url,
        storage_path: value.storage_path,
        alt: value.alt.trim() || null,
        alt_en: value.alt_en?.trim() || null,
        sort_order: value.sort_order,
        published: value.published,
      };
      const sb = requireSupabase();
      const result = value.id
        ? await sb.from(TABLE).update(payload).eq("id", value.id).select("id").single()
        : await sb.from(TABLE).insert(payload).select("id").single();
      if (result.error) throw new Error(result.error.message);

      let cleanupError: string | null = null;
      if (originalStoragePath && originalStoragePath !== value.storage_path) {
        try {
          await removeFile(IMAGES_BUCKET, originalStoragePath);
        } catch (e) {
          cleanupError = messageOf(e);
        }
      }
      return { cleanupError };
    },
    onSuccess: ({ cleanupError }) => {
      toast.success("Réalisation enregistrée.");
      if (cleanupError) toast.error(`Image précédente non supprimée du stockage : ${cleanupError}`);
      setDraft(null);
      setOriginalStoragePath(null);
      setNewUploadPath(null);
      refresh();
    },
    onError: (e) => toast.error(`Enregistrement impossible : ${e.message}`),
  });

  const setPublished = useMutation({
    mutationFn: async ({ id, published }: { id: string; published: boolean }) => {
      const { error } = await requireSupabase().from(TABLE).update({ published }).eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: (e) => toast.error(`Modification impossible : ${e.message}`),
  });

  const remove = useMutation({
    mutationFn: async (row: PortfolioAchievement) => {
      const { error } = await requireSupabase().from(TABLE).delete().eq("id", row.id);
      if (error) throw new Error(error.message);
      let cleanupError: string | null = null;
      if (row.storage_path) {
        try {
          await removeFile(IMAGES_BUCKET, row.storage_path);
        } catch (e) {
          cleanupError = messageOf(e);
        }
      }
      return { cleanupError };
    },
    onSuccess: ({ cleanupError }) => {
      setToDelete(null);
      refresh();
      if (cleanupError)
        toast.error(
          `Réalisation supprimée, mais l'image n'a pas été retirée du stockage : ${cleanupError}`,
        );
      else toast.success("Réalisation supprimée.");
    },
    onError: (e) => toast.error(`Suppression impossible : ${e.message}`),
  });

  const importOriginals = useMutation({
    mutationFn: async () => {
      const pending = rows.filter(
        (row) => !row.storage_path && ORIGINAL_LOCAL_IMAGES.has(row.image_url),
      );
      let imported = 0;
      for (const row of pending) {
        try {
          const response = await fetch(row.image_url);
          if (!response.ok) throw new Error(`Lecture du fichier impossible (${response.status}).`);
          const blob = await response.blob();
          const filename = row.image_url.split("/").pop() ?? "image";
          const file = new File([blob], filename, {
            type: blob.type || "application/octet-stream",
          });
          const uploaded = await uploadFile(IMAGES_BUCKET, file, "realisations");
          const { error } = await requireSupabase()
            .from(TABLE)
            .update({ image_url: uploaded.url, storage_path: uploaded.path })
            .eq("id", row.id);
          if (error) {
            try {
              await removeFile(IMAGES_BUCKET, uploaded.path);
            } catch (cleanupError) {
              throw new Error(
                `${error.message}; nettoyage du fichier importé impossible : ${messageOf(cleanupError)}`,
              );
            }
            throw new Error(error.message);
          }
          imported += 1;
        } catch (e) {
          throw new Error(
            `${imported} image(s) importée(s) avant l'échec sur « ${row.title} » : ${messageOf(e)}`,
          );
        }
      }
      return imported;
    },
    onSuccess: (count) => {
      refresh();
      toast.success(
        count
          ? `${count} image(s) originale(s) copiée(s) dans Supabase Storage.`
          : "Aucune image locale à importer.",
      );
    },
    onError: (e) => {
      refresh();
      toast.error(`Import interrompu : ${e.message}`);
    },
  });

  function openCreate() {
    const category: AchievementCategory = "Affiche";
    const sort_order =
      Math.max(0, ...rows.filter((row) => row.category === category).map((row) => row.sort_order)) +
      1;
    setOriginalStoragePath(null);
    setNewUploadPath(null);
    setDraft({
      title: "",
      title_en: "",
      category,
      image_url: "",
      storage_path: null,
      alt: "",
      alt_en: "",
      sort_order,
      published: true,
    });
  }

  function openEdit(row: PortfolioAchievement) {
    setOriginalStoragePath(row.storage_path);
    setNewUploadPath(null);
    setDraft({ ...row, alt: row.alt ?? "" });
  }

  async function closeEditor() {
    if (uploading || save.isPending) return;
    const pendingPath = newUploadPath;
    setDraft(null);
    setNewUploadPath(null);
    setOriginalStoragePath(null);
    if (pendingPath) {
      try {
        await removeFile(IMAGES_BUCKET, pendingPath);
      } catch (e) {
        toast.error(`Téléversement temporaire non supprimé : ${messageOf(e)}`);
      }
    }
  }

  async function selectImage(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Choisissez une image (JPG, PNG, WebP…).");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error("Image trop lourde (8 Mo maximum).");
      return;
    }
    setUploading(true);
    try {
      const uploaded = await uploadFile(IMAGES_BUCKET, file, "realisations");
      const previousUpload = newUploadPath;
      setDraft((current) =>
        current ? { ...current, image_url: uploaded.url, storage_path: uploaded.path } : current,
      );
      setNewUploadPath(uploaded.path);
      if (previousUpload) {
        try {
          await removeFile(IMAGES_BUCKET, previousUpload);
        } catch (e) {
          toast.error(
            `Nouvelle image envoyée, mais l'image temporaire précédente n'a pas été supprimée : ${messageOf(e)}`,
          );
        }
      }
      toast.success("Image téléversée.");
    } catch (e) {
      toast.error(`Téléversement impossible : ${messageOf(e)}`);
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  const pendingImportCount = rows.filter(
    (row) => !row.storage_path && ORIGINAL_LOCAL_IMAGES.has(row.image_url),
  ).length;

  return (
    <div>
      <AdminTitle title="Réalisations">
        <button type="button" className={primaryBtn} onClick={openCreate}>
          <Plus className="h-4 w-4" /> Ajouter
        </button>
      </AdminTitle>

      {pendingImportCount > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">
            {pendingImportCount} image(s) d'origine utilisent encore leur chemin local.
          </p>
          <button
            type="button"
            className={primaryBtn}
            disabled={importOriginals.isPending}
            onClick={() => importOriginals.mutate()}
          >
            {importOriginals.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Copier les images dans Supabase Storage
          </button>
        </div>
      )}

      {isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
      {!isLoading && !error && rows.length === 0 && (
        <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Aucune réalisation pour le moment. Cliquez sur « Ajouter ».
        </p>
      )}

      <div className="space-y-8">
        {CATEGORIES.map((category) => {
          const group = rows.filter((row) => row.category === category);
          return (
            <section key={category}>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                {category}
              </h2>
              <ul className="divide-y divide-border rounded-lg border border-border bg-card">
                {group.length === 0 && (
                  <li className="px-4 py-5 text-sm text-muted-foreground">
                    Aucune image dans cette catégorie.
                  </li>
                )}
                {group.map((row) => (
                  <li
                    key={row.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-4">
                      <img
                        src={row.image_url}
                        alt={row.alt ?? row.title}
                        className="h-16 w-16 shrink-0 rounded-md border border-border object-contain p-1"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{row.title}</p>
                        <p className="text-xs text-muted-foreground">
                          Ordre {row.sort_order}
                          {row.published ? "" : " · Masquée du site"}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Switch
                        checked={row.published}
                        aria-label={`Afficher ${row.title} sur le site`}
                        disabled={setPublished.isPending}
                        onCheckedChange={(published) =>
                          setPublished.mutate({ id: row.id, published })
                        }
                      />
                      <button
                        type="button"
                        aria-label={`Modifier ${row.title}`}
                        onClick={() => openEdit(row)}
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
            </section>
          );
        })}
      </div>

      <Dialog
        open={!!draft}
        onOpenChange={(open) => {
          if (!open) void closeEditor();
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {draft?.id ? "Modifier la réalisation" : "Ajouter une réalisation"}
            </DialogTitle>
          </DialogHeader>
          {draft && (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!draft.title.trim()) {
                  toast.error("Le titre est obligatoire.");
                  return;
                }
                if (!draft.image_url) {
                  toast.error("Choisissez une image.");
                  return;
                }
                if (!Number.isInteger(draft.sort_order) || draft.sort_order < 0) {
                  toast.error("L'ordre doit être un nombre entier positif ou nul.");
                  return;
                }
                save.mutate(draft);
              }}
            >
              <Field label="Titre *">
                <input
                  className={inputCls}
                  value={draft.title}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                  required
                />
              </Field>
              <Field label="Titre (anglais)">
                <input
                  className={inputCls}
                  value={draft.title_en ?? ""}
                  onChange={(event) => setDraft({ ...draft, title_en: event.target.value })}
                />
              </Field>
              <Field label="Catégorie *">
                <select
                  className={inputCls}
                  value={draft.category}
                  onChange={(event) => {
                    const category = CATEGORIES.find((value) => value === event.target.value);
                    if (category) setDraft({ ...draft, category });
                  }}
                >
                  {CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Ordre d'affichage">
                <input
                  type="number"
                  min={0}
                  step={1}
                  className={inputCls}
                  value={draft.sort_order}
                  onChange={(event) =>
                    setDraft({ ...draft, sort_order: Number(event.target.value) })
                  }
                />
              </Field>
              <Field label="Texte alternatif">
                <input
                  className={inputCls}
                  value={draft.alt}
                  onChange={(event) => setDraft({ ...draft, alt: event.target.value })}
                />
              </Field>
              <Field label="Texte alternatif (anglais)">
                <input
                  className={inputCls}
                  value={draft.alt_en ?? ""}
                  onChange={(event) => setDraft({ ...draft, alt_en: event.target.value })}
                />
              </Field>
              <div>
                <span className="text-sm font-medium">Image *</span>
                <div className="mt-1.5 flex items-center gap-4">
                  <div className="grid h-28 w-28 shrink-0 place-items-center overflow-hidden rounded-md border border-border bg-muted">
                    {draft.image_url ? (
                      <img
                        src={draft.image_url}
                        alt={draft.alt || draft.title}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <ImagePlus className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={() => fileInput.current?.click()}
                      disabled={uploading || save.isPending}
                      className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-muted disabled:opacity-60"
                    >
                      {uploading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ImagePlus className="h-4 w-4" />
                      )}
                      {draft.image_url ? "Remplacer l'image" : "Téléverser une image"}
                    </button>
                    <p className="mt-2 text-xs text-muted-foreground">
                      JPG, PNG ou WebP · 8 Mo maximum
                    </p>
                    <input
                      ref={fileInput}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(event) => void selectImage(event.target.files?.[0])}
                    />
                  </div>
                </div>
              </div>
              <label className="flex items-center gap-3 text-sm">
                <Switch
                  checked={draft.published}
                  onCheckedChange={(published) => setDraft({ ...draft, published })}
                />
                Afficher sur le site public
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => void closeEditor()}
                  disabled={save.isPending || uploading}
                  className="rounded-md px-4 py-2.5 text-sm hover:bg-muted"
                >
                  Annuler
                </button>
                <button type="submit" disabled={save.isPending || uploading} className={primaryBtn}>
                  {save.isPending ? "Enregistrement…" : "Enregistrer"}
                </button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette réalisation ?</AlertDialogTitle>
            <AlertDialogDescription>
              « {toDelete?.title} » sera retirée du site et de la liste d'administration.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (toDelete) remove.mutate(toDelete);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {remove.isPending ? "Suppression…" : "Supprimer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

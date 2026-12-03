import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { requireSupabase } from "@/lib/supabase";
import { uploadProjectDraftAsset } from "@/lib/storage";
import { useProjectDraftPreview } from "@/hooks/useProjectDraftPreview";
import { useProjectDraftAssetLeaseRenewal } from "@/hooks/useProjectDraftAssetLeaseRenewal";
import {
  createProjectDraftImage,
  deleteProjectDraftImage,
  loadProjectDraft,
  updateProjectDraftImage,
  type ProjectDraftAssetLease,
} from "@/lib/projectDrafts";
import {
  saveProjectDraftWithAssetLeases,
  uploadProjectDraftCoverWithLease,
} from "@/lib/projectDraftCovers";
import type {
  Project,
  ProjectDraft,
  ProjectDraftContent,
  ProjectDraftImage,
  ProjectDraftPublicationReceipt,
  ProjectImage,
  ProjectType,
} from "@/lib/types";
import { PROJECT_TYPE_LABELS } from "@/lib/types";
import { Field, inputCls, primaryBtn } from "./fields";

const EMPTY_IMAGES: ProjectDraftImage[] = [];

const textFields: {
  key: keyof ProjectDraftContent;
  label: string;
  multiline?: boolean;
}[] = [
  { key: "slug", label: "Slug d’URL" },
  { key: "title", label: "Titre" },
  { key: "title_en", label: "Titre (anglais)" },
  { key: "category", label: "Catégorie" },
  { key: "category_en", label: "Catégorie (anglais)" },
  { key: "short_description", label: "Résumé", multiline: true },
  { key: "short_description_en", label: "Résumé (anglais)", multiline: true },
  { key: "period", label: "Période" },
  { key: "period_en", label: "Période (anglais)" },
  { key: "presentation", label: "Présentation", multiline: true },
  { key: "presentation_en", label: "Présentation (anglais)", multiline: true },
  { key: "context", label: "Contexte", multiline: true },
  { key: "context_en", label: "Contexte (anglais)", multiline: true },
  { key: "problem", label: "Problématique", multiline: true },
  { key: "problem_en", label: "Problématique (anglais)", multiline: true },
  { key: "objectives", label: "Objectifs", multiline: true },
  { key: "objectives_en", label: "Objectifs (anglais)", multiline: true },
  { key: "role", label: "Rôle et responsabilités", multiline: true },
  { key: "role_en", label: "Rôle et responsabilités (anglais)", multiline: true },
  { key: "approach", label: "Démarche", multiline: true },
  { key: "approach_en", label: "Démarche (anglais)", multiline: true },
  { key: "tools", label: "Outils utilisés" },
  { key: "tools_en", label: "Outils utilisés (anglais)" },
  { key: "achievements", label: "Réalisations", multiline: true },
  { key: "achievements_en", label: "Réalisations (anglais)", multiline: true },
  { key: "results", label: "Résultats", multiline: true },
  { key: "results_en", label: "Résultats (anglais)", multiline: true },
  { key: "external_url", label: "Lien externe" },
];

function contentFromDraft(draft: ProjectDraft): ProjectDraftContent {
  return {
    slug: draft.slug,
    title: draft.title,
    title_en: draft.title_en,
    category: draft.category,
    category_en: draft.category_en,
    project_type: draft.project_type,
    short_description: draft.short_description,
    short_description_en: draft.short_description_en,
    period: draft.period,
    period_en: draft.period_en,
    cover_source: draft.cover_source,
    cover_url: draft.cover_url,
    cover_private_path: draft.cover_private_path,
    presentation: draft.presentation,
    presentation_en: draft.presentation_en,
    context: draft.context,
    context_en: draft.context_en,
    problem: draft.problem,
    problem_en: draft.problem_en,
    objectives: draft.objectives,
    objectives_en: draft.objectives_en,
    role: draft.role,
    role_en: draft.role_en,
    approach: draft.approach,
    approach_en: draft.approach_en,
    tools: draft.tools,
    tools_en: draft.tools_en,
    achievements: draft.achievements,
    achievements_en: draft.achievements_en,
    results: draft.results,
    results_en: draft.results_en,
    external_url: draft.external_url,
    sort_order: draft.sort_order,
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Une erreur inattendue est survenue.";
}

function PrivateDraftImagePreview({ path }: { path: string }) {
  const preview = useProjectDraftPreview(path);

  return (
    <div className="relative grid h-28 w-full place-items-center overflow-hidden rounded bg-muted">
      {preview.url ? (
        <img src={preview.url} alt="" className="h-full w-full object-contain" />
      ) : (
        <span className="px-2 text-center text-xs text-muted-foreground">
          {preview.isRefreshing ? "Chargement de l’aperçu…" : "Aperçu indisponible"}
        </span>
      )}
      {preview.error && (
        <div className="absolute z-10 rounded bg-background/95 p-2 text-center text-xs shadow">
          <p className="text-destructive">{preview.error}</p>
          <button type="button" className="mt-1 underline" onClick={preview.retry}>
            Réessayer
          </button>
        </div>
      )}
    </div>
  );
}

export function ProjectDraftEditor({
  draftId,
  project,
  publicationReceipt,
  onClose,
}: {
  draftId: string;
  project: Project | null;
  publicationReceipt: ProjectDraftPublicationReceipt | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const coverFileInput = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<ProjectDraftContent | null>(null);
  const [uploading, setUploading] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const [pendingCoverLeases, setPendingCoverLeases] = useState<ProjectDraftAssetLease[]>([]);
  const [imageAlt, setImageAlt] = useState("");
  const [imageAltEn, setImageAltEn] = useState("");
  const [externalImageUrl, setExternalImageUrl] = useState("");
  const [externalAlt, setExternalAlt] = useState("");
  const [externalAltEn, setExternalAltEn] = useState("");

  const detail = useQuery({
    queryKey: ["admin", "project-draft", draftId],
    queryFn: () => loadProjectDraft(draftId),
  });
  const draftImages = detail.data?.images ?? EMPTY_IMAGES;
  const currentDraft = detail.data?.draft;
  const currentProjectId = currentDraft?.project_id ?? project?.id ?? null;
  const coverPreview = useProjectDraftPreview(
    form?.cover_source === "private" ? form.cover_private_path : null,
  );
  const publishedImages = useQuery({
    queryKey: ["admin", "project-images", currentProjectId],
    enabled: currentProjectId !== null,
    queryFn: async (): Promise<ProjectImage[]> => {
      if (!currentProjectId) return [];
      const { data, error } = await requireSupabase()
        .from("project_images")
        .select("*")
        .eq("project_id", currentProjectId)
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as ProjectImage[];
    },
  });

  useEffect(() => {
    if (detail.data && detail.isFetchedAfterMount && form === null) {
      setForm(contentFromDraft(detail.data.draft));
    }
  }, [detail.data, detail.isFetchedAfterMount, form]);

  const handleLeaseRenewed = useCallback((lease: ProjectDraftAssetLease, expiresAt: string) => {
    setPendingCoverLeases((current) =>
      current.map((item) =>
        item.storage_path === lease.storage_path ? { ...item, expires_at: expiresAt } : item,
      ),
    );
  }, []);
  const { errors: leaseErrors, retry: renewLeaseNow } = useProjectDraftAssetLeaseRenewal(
    pendingCoverLeases,
    draftId,
    handleLeaseRenewed,
  );

  function setTextField(key: keyof ProjectDraftContent, value: string) {
    setForm((current) => (current ? { ...current, [key]: value } : current));
  }

  async function refreshDraft() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "project-draft", draftId] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "project-drafts"] }),
    ]);
  }

  async function saveDraft(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;
    if (!form.title.trim() || !form.slug.trim() || !form.category.trim()) {
      toast.error("Le titre, le slug et la catégorie sont obligatoires.");
      return;
    }
    if (
      (form.cover_source === "url" && !form.cover_url?.trim()) ||
      (form.cover_source === "private" && !form.cover_private_path?.trim()) ||
      (form.cover_source === "none" && (form.cover_url || form.cover_private_path))
    ) {
      toast.error("La source de la couverture est incomplète ou incohérente.");
      return;
    }
    try {
      const result = await saveProjectDraftWithAssetLeases(draftId, form, pendingCoverLeases);
      setPendingCoverLeases([]);
      setForm(contentFromDraft(result.draft));
      await refreshDraft();
      if (result.releaseErrors.length > 0) {
        toast.warning(
          `Brouillon enregistré, mais ${result.releaseErrors.length} réservation(s) n’ont pas pu être libérée(s). Elles expireront automatiquement.`,
        );
      } else {
        toast.success("Brouillon enregistré. Le site public n’a pas été modifié.");
      }
    } catch (error) {
      toast.error(`Enregistrement du brouillon impossible : ${errorMessage(error)}`);
    }
  }

  async function addPrivateImage() {
    const file = fileInput.current?.files?.[0];
    if (!file) return;
    setUploading(true);
    let uploadedPath: string | null = null;
    try {
      uploadedPath = await uploadProjectDraftAsset(file, draftId);
      const nextOrder = Math.max(-1, ...draftImages.map((image) => image.sort_order)) + 1;
      await createProjectDraftImage({
        draft_id: draftId,
        source_kind: "private",
        published_image_id: null,
        private_path: uploadedPath,
        external_url: null,
        alt: imageAlt.trim() || null,
        alt_en: imageAltEn.trim() || null,
        sort_order: nextOrder,
      });
      setImageAlt("");
      setImageAltEn("");
      await refreshDraft();
      toast.success("Image ajoutée au brouillon privé.");
    } catch (error) {
      const prefix = uploadedPath
        ? "Le fichier téléversé reste privé, mais sa référence n’a pas été enregistrée. "
        : "";
      toast.error(`${prefix}${errorMessage(error)}`);
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function addExternalImage() {
    const url = externalImageUrl.trim();
    if (!/^https?:\/\//i.test(url)) {
      toast.error("L’URL de l’image doit commencer par http:// ou https://.");
      return;
    }
    try {
      const nextOrder = Math.max(-1, ...draftImages.map((image) => image.sort_order)) + 1;
      await createProjectDraftImage({
        draft_id: draftId,
        source_kind: "external",
        published_image_id: null,
        private_path: null,
        external_url: url,
        alt: externalAlt.trim() || null,
        alt_en: externalAltEn.trim() || null,
        sort_order: nextOrder,
      });
      setExternalImageUrl("");
      setExternalAlt("");
      setExternalAltEn("");
      await refreshDraft();
    } catch (error) {
      toast.error(`Ajout de l’URL impossible : ${errorMessage(error)}`);
    }
  }

  async function removeDraftImage(image: ProjectDraftImage) {
    const accepted = window.confirm(
      "Retirer cette référence du brouillon ? L’image publiée ne sera pas supprimée. Les fichiers privés restent dans le bucket privé.",
    );
    if (!accepted) return;
    try {
      await deleteProjectDraftImage(image.id);
      await refreshDraft();
    } catch (error) {
      toast.error(`Retrait de l’image impossible : ${errorMessage(error)}`);
    }
  }

  async function updateImage(
    image: ProjectDraftImage,
    updates: Pick<ProjectDraftImage, "alt" | "alt_en" | "sort_order">,
  ) {
    try {
      await updateProjectDraftImage(image.id, updates);
      await refreshDraft();
    } catch (error) {
      toast.error(`Mise à jour de l’image impossible : ${errorMessage(error)}`);
    }
  }

  async function replaceCover(file: File | undefined) {
    if (!file || !form || coverUploading) return;
    setCoverUploading(true);
    try {
      const lease = await uploadProjectDraftCoverWithLease(
        file,
        draftId,
        (reservedLease) => {
          setPendingCoverLeases((current) => [
            ...current.filter((item) => item.storage_path !== reservedLease.storage_path),
            reservedLease,
          ]);
        },
        (storagePath) => {
          setPendingCoverLeases((current) =>
            current.filter((item) => item.storage_path !== storagePath),
          );
        },
      );
      setPendingCoverLeases((current) => [
        ...current.filter((item) => item.storage_path !== lease.storage_path),
        lease,
      ]);
      setForm((current) =>
        current
          ? {
              ...current,
              cover_source: "private",
              cover_url: null,
              cover_private_path: lease.storage_path,
            }
          : current,
      );
      toast.success("Nouvelle couverture téléversée dans le stockage privé.");
    } catch (error) {
      toast.error(`Téléversement de la couverture impossible : ${errorMessage(error)}`);
    } finally {
      setCoverUploading(false);
      if (coverFileInput.current) coverFileInput.current.value = "";
    }
  }

  async function retryLeaseRenewal(lease: ProjectDraftAssetLease) {
    try {
      await renewLeaseNow(lease);
    } catch (error) {
      toast.error(`Renouvellement de la réservation impossible : ${errorMessage(error)}`);
    }
  }

  if (detail.error) {
    return <p className="py-6 text-sm text-destructive">{detail.error.message}</p>;
  }
  if (detail.isLoading || !form) {
    return <p className="py-6 text-sm text-muted-foreground">Chargement du brouillon…</p>;
  }

  const status = project?.published
    ? publicationReceipt?.draft_version === currentDraft?.draft_version
      ? "Publié"
      : "Modifications en attente"
    : "Brouillon";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          État : <strong className="text-foreground">{status}</strong>
          {currentDraft && ` · Version ${currentDraft.draft_version}`}
        </p>
        <button
          type="button"
          className="rounded-md px-3 py-2 text-sm hover:bg-muted"
          onClick={onClose}
        >
          Fermer
        </button>
      </div>

      <form className="space-y-5" onSubmit={(event) => void saveDraft(event)}>
        {textFields.map((field) => {
          const value = String(form[field.key] ?? "");
          return (
            <Field
              key={field.key}
              label={field.label + (["slug", "title", "category"].includes(field.key) ? " *" : "")}
            >
              {field.multiline ? (
                <textarea
                  rows={4}
                  className={inputCls}
                  value={value}
                  onChange={(event) => setTextField(field.key, event.target.value)}
                />
              ) : (
                <input
                  className={inputCls}
                  value={value}
                  onChange={(event) => setTextField(field.key, event.target.value)}
                />
              )}
            </Field>
          );
        })}

        <Field label="Type de projet">
          <select
            className={inputCls}
            value={form.project_type}
            onChange={(event) => {
              const value = event.target.value;
              if (Object.prototype.hasOwnProperty.call(PROJECT_TYPE_LABELS, value)) {
                setForm({ ...form, project_type: value as ProjectType });
              }
            }}
          >
            {Object.entries(PROJECT_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Ordre d’affichage (brouillon)">
          <input
            type="number"
            className={inputCls}
            value={form.sort_order}
            onChange={(event) => setForm({ ...form, sort_order: Number(event.target.value) || 0 })}
          />
        </Field>

        <section className="space-y-3 rounded-lg border border-border p-4">
          <h3 className="font-medium">Couverture du brouillon</h3>
          {form.cover_source === "url" && form.cover_url && (
            <img src={form.cover_url} alt="" className="h-40 max-w-full rounded object-contain" />
          )}
          {form.cover_source === "private" && coverPreview.url && (
            <img src={coverPreview.url} alt="" className="h-40 max-w-full rounded object-contain" />
          )}
          {form.cover_source === "private" && coverPreview.isRefreshing && !coverPreview.url && (
            <p className="text-sm text-muted-foreground">Chargement de l’aperçu de couverture…</p>
          )}
          {form.cover_source === "private" && coverPreview.error && (
            <div className="text-sm text-destructive">
              <p>{coverPreview.error}</p>
              <button type="button" className="mt-1 underline" onClick={coverPreview.retry}>
                Réessayer l’aperçu
              </button>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-md border border-border px-3 py-2 text-sm"
              disabled={coverUploading}
              onClick={() => coverFileInput.current?.click()}
            >
              {coverUploading
                ? "Réservation et téléversement…"
                : "Téléverser/remplacer par un fichier privé"}
            </button>
            {form.cover_source !== "url" && (
              <button
                type="button"
                className="rounded-md border border-border px-3 py-2 text-sm"
                onClick={() =>
                  setForm({ ...form, cover_source: "url", cover_url: "", cover_private_path: null })
                }
              >
                Utiliser une URL
              </button>
            )}
            {form.cover_source !== "none" && (
              <button
                type="button"
                className="rounded-md px-3 py-2 text-sm text-destructive hover:bg-destructive/10"
                onClick={() =>
                  setForm({
                    ...form,
                    cover_source: "none",
                    cover_url: null,
                    cover_private_path: null,
                  })
                }
              >
                Retirer de ce brouillon
              </button>
            )}
          </div>
          <input
            ref={coverFileInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => void replaceCover(event.target.files?.[0])}
          />
          {form.cover_source === "url" && (
            <Field label="URL de couverture">
              <input
                className={inputCls}
                value={form.cover_url ?? ""}
                onChange={(event) => setForm({ ...form, cover_url: event.target.value })}
              />
            </Field>
          )}
          <p className="text-xs text-muted-foreground">
            La réservation temporaire protège le fichier jusqu’à l’enregistrement ou son expiration.
            Le site public n’est pas modifié.
          </p>
          {pendingCoverLeases.map((lease) =>
            leaseErrors[lease.storage_path] ? (
              <div key={lease.storage_path} className="text-sm text-destructive">
                <p>{leaseErrors[lease.storage_path]}</p>
                <button
                  type="button"
                  className="mt-1 underline"
                  onClick={() => void retryLeaseRenewal(lease)}
                >
                  Réessayer le renouvellement
                </button>
              </div>
            ) : null,
          )}
        </section>

        <section className="space-y-4 rounded-lg border border-border p-4">
          <div>
            <h3 className="font-medium">Galerie du brouillon</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Les images publiées restent des références. Retirer une référence ici ne supprime ni
              sa ligne publique ni son fichier.
            </p>
          </div>

          {publishedImages.error && (
            <p className="text-sm text-destructive">{publishedImages.error.message}</p>
          )}
          {draftImages.length === 0 && (
            <p className="text-sm text-muted-foreground">Aucune image dans ce brouillon.</p>
          )}
          <div className="space-y-4">
            {draftImages.map((image) => {
              const publishedImage = image.published_image_id
                ? publishedImages.data?.find(
                    (candidate) => candidate.id === image.published_image_id,
                  )
                : undefined;
              const preview =
                image.source_kind === "published"
                  ? publishedImage?.url
                  : image.source_kind === "external"
                    ? (image.external_url ?? undefined)
                    : undefined;
              return (
                <article
                  key={image.id}
                  className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-[120px_minmax(0,1fr)]"
                >
                  {image.source_kind === "private" && image.private_path ? (
                    <PrivateDraftImagePreview path={image.private_path} />
                  ) : (
                    <div className="grid h-28 place-items-center overflow-hidden rounded bg-muted">
                      {preview ? (
                        <img src={preview} alt="" className="h-full w-full object-contain" />
                      ) : (
                        <span className="px-2 text-center text-xs text-muted-foreground">
                          {image.source_kind === "private"
                            ? "Chemin privé manquant"
                            : image.source_kind === "published"
                              ? "Référence publiée introuvable"
                              : "Aperçu indisponible"}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="space-y-3">
                    <p className="text-xs text-muted-foreground">
                      Source :{" "}
                      {image.source_kind === "published"
                        ? "image publiée (référence)"
                        : image.source_kind === "private"
                          ? "fichier privé"
                          : "URL externe"}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Texte alternatif">
                        <input
                          className={inputCls}
                          defaultValue={image.alt ?? ""}
                          onBlur={(event) =>
                            void updateImage(image, {
                              alt: event.target.value.trim() || null,
                              alt_en: image.alt_en,
                              sort_order: image.sort_order,
                            })
                          }
                        />
                      </Field>
                      <Field label="Texte alternatif (anglais)">
                        <input
                          className={inputCls}
                          defaultValue={image.alt_en ?? ""}
                          onBlur={(event) =>
                            void updateImage(image, {
                              alt: image.alt,
                              alt_en: event.target.value.trim() || null,
                              sort_order: image.sort_order,
                            })
                          }
                        />
                      </Field>
                      <Field label="Ordre dans le brouillon">
                        <input
                          type="number"
                          className={inputCls}
                          defaultValue={image.sort_order}
                          onBlur={(event) =>
                            void updateImage(image, {
                              alt: image.alt,
                              alt_en: image.alt_en,
                              sort_order: Number(event.target.value) || 0,
                            })
                          }
                        />
                      </Field>
                    </div>
                    <button
                      type="button"
                      className="rounded-md px-3 py-2 text-sm text-destructive hover:bg-destructive/10"
                      onClick={() => void removeDraftImage(image)}
                    >
                      Retirer du brouillon
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="grid gap-3 rounded-md bg-muted/40 p-3">
            <h4 className="text-sm font-medium">Ajouter une image privée</h4>
            <Field label="Texte alternatif">
              <input
                className={inputCls}
                value={imageAlt}
                onChange={(event) => setImageAlt(event.target.value)}
              />
            </Field>
            <Field label="Texte alternatif (anglais)">
              <input
                className={inputCls}
                value={imageAltEn}
                onChange={(event) => setImageAltEn(event.target.value)}
              />
            </Field>
            <input ref={fileInput} type="file" accept="image/*" />
            <button
              type="button"
              className={primaryBtn}
              disabled={uploading}
              onClick={() => void addPrivateImage()}
            >
              {uploading ? "Téléversement…" : "Ajouter au brouillon"}
            </button>
          </div>

          <div className="grid gap-3 rounded-md bg-muted/40 p-3">
            <h4 className="text-sm font-medium">Ajouter une URL d’image externe</h4>
            <Field label="URL HTTP/HTTPS">
              <input
                className={inputCls}
                value={externalImageUrl}
                onChange={(event) => setExternalImageUrl(event.target.value)}
              />
            </Field>
            <Field label="Texte alternatif">
              <input
                className={inputCls}
                value={externalAlt}
                onChange={(event) => setExternalAlt(event.target.value)}
              />
            </Field>
            <Field label="Texte alternatif (anglais)">
              <input
                className={inputCls}
                value={externalAltEn}
                onChange={(event) => setExternalAltEn(event.target.value)}
              />
            </Field>
            <button
              type="button"
              className="rounded-md border border-border px-3 py-2 text-sm"
              onClick={() => void addExternalImage()}
            >
              Ajouter l’URL au brouillon
            </button>
          </div>
        </section>

        <div className="flex flex-wrap justify-end gap-3 border-t border-border pt-4">
          <button
            type="button"
            className="rounded-md px-4 py-2.5 text-sm hover:bg-muted"
            onClick={onClose}
          >
            Fermer sans enregistrer les champs
          </button>
          <button
            type="submit"
            disabled={detail.isFetching || coverUploading}
            className={primaryBtn}
          >
            Enregistrer le brouillon
          </button>
        </div>
      </form>
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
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
import { useSingleton } from "@/components/admin/SingletonForm";
import { AdminTitle, primaryBtn } from "@/components/admin/fields";
import { requestCvSignedUrl } from "@/lib/cv";
import { CV_BUCKET, removeFile, uploadPrivateCv } from "@/lib/storage";
import type { Profile } from "@/lib/types";

export const Route = createFileRoute("/admin/cv")({ component: CvAdmin });

type CvLanguage = "fr" | "en";

function CvAdmin() {
  const { draft, setDraft, save, isLoading } = useSingleton<Profile>("profiles", "profile");
  const refs = useRef<Record<CvLanguage, HTMLInputElement | null>>({ fr: null, en: null });
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<CvLanguage | null>(null);
  const qc = useQueryClient();
  const frenchUrlQuery = useQuery({
    queryKey: ["admin-cv-signed-url", "fr", draft?.cv_path],
    queryFn: () => requestCvSignedUrl("fr"),
    enabled: Boolean(draft?.cv_path),
    staleTime: 4 * 60 * 1000,
    refetchInterval: draft?.cv_path ? 4 * 60 * 1000 : false,
  });
  const englishUrlQuery = useQuery({
    queryKey: ["admin-cv-signed-url", "en", draft?.cv_path_en],
    queryFn: () => requestCvSignedUrl("en"),
    enabled: Boolean(draft?.cv_path_en),
    staleTime: 4 * 60 * 1000,
    refetchInterval: draft?.cv_path_en ? 4 * 60 * 1000 : false,
  });

  if (isLoading || !draft) return <p className="text-sm text-muted-foreground">Chargement…</p>;

  async function upload(file: File | undefined, language: CvLanguage) {
    if (!file || !draft) return;
    if (file.type !== "application/pdf") {
      toast.error("Le CV doit être un fichier PDF.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Fichier trop lourd (10 Mo maximum).");
      return;
    }
    setBusy(true);
    try {
      const path = await uploadPrivateCv(file);
      const oldPath = language === "fr" ? draft.cv_path : draft.cv_path_en;
      const updatedAt = new Date().toISOString();
      const updates: Partial<Profile> =
        language === "fr"
          ? { cv_url: null, cv_path: path, cv_updated_at: updatedAt }
          : { cv_path_en: path, cv_updated_at_en: updatedAt };
      try {
        await save.mutateAsync(updates);
      } catch (error) {
        try {
          await removeFile(CV_BUCKET, path);
        } catch (cleanupError) {
          console.error(
            "Impossible de supprimer le nouveau CV après échec de l'enregistrement.",
            cleanupError,
          );
        }
        throw error;
      }
      setDraft({ ...draft, ...updates });
      void qc.invalidateQueries({ queryKey: ["profile"] });
      if (oldPath) {
        try {
          await removeFile(CV_BUCKET, oldPath);
        } catch {
          toast.error(
            "Le CV a été remplacé, mais l'ancien fichier privé n'a pas pu être supprimé.",
          );
        }
      }
    } catch (error) {
      toast.error(
        `Téléversement impossible : ${error instanceof Error ? error.message : "Erreur inattendue."}`,
      );
    } finally {
      setBusy(false);
      const input = refs.current[language];
      if (input) input.value = "";
    }
  }

  async function remove(language: CvLanguage) {
    if (!draft) return;
    const oldPath = language === "fr" ? draft.cv_path : draft.cv_path_en;
    const updates: Partial<Profile> =
      language === "fr"
        ? { cv_url: null, cv_path: null, cv_updated_at: null }
        : { cv_path_en: null, cv_updated_at_en: null };
    try {
      await save.mutateAsync(updates);
      setDraft({ ...draft, ...updates });
      setConfirm(null);
      void qc.invalidateQueries({ queryKey: ["profile"] });
      if (oldPath) {
        try {
          await removeFile(CV_BUCKET, oldPath);
        } catch {
          toast.error(
            "Le CV a été retiré du profil, mais l'ancien fichier privé n'a pas pu être supprimé.",
          );
        }
      }
    } catch (error) {
      toast.error(
        `Suppression impossible : ${error instanceof Error ? error.message : "Erreur inattendue."}`,
      );
    }
  }

  const sections = [
    {
      language: "fr" as const,
      label: "CV français",
      path: draft.cv_path,
      updatedAt: draft.cv_updated_at,
      query: frenchUrlQuery,
    },
    {
      language: "en" as const,
      label: "CV anglais",
      path: draft.cv_path_en,
      updatedAt: draft.cv_updated_at_en,
      query: englishUrlQuery,
    },
  ];

  return (
    <div>
      <AdminTitle title="Mon CV" />
      <div className="space-y-8 rounded-lg border border-border bg-card p-6">
        <label className="flex items-center gap-3 text-sm">
          <Switch
            checked={draft.cv_visible}
            onCheckedChange={(visible) => save.mutate({ cv_visible: visible })}
          />
          Afficher le CV sur le site public
        </label>
        {sections.map((section) => (
          <section key={section.language} className="space-y-4 border-t border-border pt-6">
            <h2 className="font-display text-2xl">{section.label}</h2>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className={primaryBtn}
                disabled={busy}
                onClick={() => refs.current[section.language]?.click()}
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileUp className="h-4 w-4" />
                )}
                {section.path ? "Remplacer le PDF" : "Téléverser un PDF"}
              </button>
              {section.path && (
                <button
                  type="button"
                  onClick={() => setConfirm(section.language)}
                  className="inline-flex items-center gap-2 rounded-md px-4 py-2.5 text-sm text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-4 w-4" />
                  Supprimer
                </button>
              )}
              <input
                ref={(element) => {
                  refs.current[section.language] = element;
                }}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(event) => void upload(event.target.files?.[0], section.language)}
              />
            </div>
            {section.path ? (
              <>
                {section.updatedAt && (
                  <p className="text-sm text-muted-foreground">
                    Mis à jour le {new Date(section.updatedAt).toLocaleDateString("fr-FR")}
                  </p>
                )}
                {section.query.data?.url ? (
                  <iframe
                    src={section.query.data.url}
                    title={`Aperçu du ${section.label}`}
                    className="h-[70vh] w-full rounded-md border border-border"
                  />
                ) : section.query.isError ? (
                  <p
                    role="alert"
                    className="rounded-md border border-destructive/30 p-4 text-sm text-destructive"
                  >
                    Impossible de charger l’aperçu du CV.
                  </p>
                ) : (
                  <p className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                    Chargement de l’aperçu…
                  </p>
                )}
              </>
            ) : (
              <p className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                Aucun CV enregistré.
              </p>
            )}
          </section>
        ))}
      </div>
      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Supprimer le CV {confirm === "en" ? "anglais" : "français"} ?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Le fichier ne sera plus disponible sur le site.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => confirm && void remove(confirm)}
              className="bg-destructive text-destructive-foreground"
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { Switch } from "@/components/ui/switch";
import { useSingleton, SaveBar } from "@/components/admin/SingletonForm";
import { AdminTitle, Field, ImageField, inputCls } from "@/components/admin/fields";
import { fallbackSettings } from "@/lib/fallback";
import type { SiteSettings } from "@/lib/types";

export const Route = createFileRoute("/admin/parametres")({ component: SettingsAdmin });

function SettingsAdmin() {
  const { draft, setDraft, save, isLoading, error } = useSingleton<SiteSettings>(
    "site_settings",
    "settings",
  );
  if (isLoading || !draft)
    return <p className="text-sm text-muted-foreground">{error ? error.message : "Chargement…"}</p>;
  const set = (k: keyof SiteSettings, v: unknown) => setDraft({ ...draft, [k]: v });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(draft);
      }}
    >
      <AdminTitle title="Paramètres" />
      <section className="mb-6 space-y-5 rounded-lg border border-border bg-card p-6">
        <div>
          <h2 className="font-display text-2xl">Mode maintenance</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Affiche un message aux visiteurs sans bloquer l’accès à l’administration.
          </p>
        </div>
        <label className="flex items-center gap-3 text-sm">
          <Switch
            checked={draft.maintenance_enabled ?? false}
            onCheckedChange={(enabled) => set("maintenance_enabled", enabled)}
          />
          <span>
            <span className="block font-medium">Activer le mode maintenance</span>
            <span className="mt-1 block text-muted-foreground">
              {draft.maintenance_enabled ? "Activé" : "Désactivé"}
            </span>
          </span>
        </label>
        <Field label="Message de maintenance (français)">
          <textarea
            rows={3}
            className={inputCls}
            value={draft.maintenance_message ?? fallbackSettings.maintenance_message ?? ""}
            onChange={(e) => set("maintenance_message", e.target.value)}
          />
        </Field>
        <Field label="Message de maintenance (anglais)">
          <textarea
            rows={3}
            className={inputCls}
            value={draft.maintenance_message_en ?? fallbackSettings.maintenance_message_en ?? ""}
            onChange={(e) => set("maintenance_message_en", e.target.value)}
          />
        </Field>
      </section>
      <div className="space-y-6 rounded-lg border border-border bg-card p-6">
        <Field label="Titre du site">
          <input
            className={inputCls}
            value={draft.site_title ?? ""}
            onChange={(e) => set("site_title", e.target.value)}
          />
        </Field>
        <Field label="Titre du site (anglais)">
          <input
            className={inputCls}
            value={draft.site_title_en ?? ""}
            onChange={(e) => set("site_title_en", e.target.value)}
          />
        </Field>
        <Field label="Description SEO" hint="160 caractères environ">
          <textarea
            rows={3}
            maxLength={300}
            className={inputCls}
            value={draft.seo_description ?? ""}
            onChange={(e) => set("seo_description", e.target.value)}
          />
        </Field>
        <Field label="Description SEO (anglais)" hint="environ 160 caractères">
          <textarea
            rows={3}
            maxLength={300}
            className={inputCls}
            value={draft.seo_description_en ?? ""}
            onChange={(e) => set("seo_description_en", e.target.value)}
          />
        </Field>
        <Field label="Mots-clés" hint="séparés par des virgules">
          <input
            className={inputCls}
            value={draft.seo_keywords ?? ""}
            onChange={(e) => set("seo_keywords", e.target.value)}
          />
        </Field>
        <Field label="Mots-clés (anglais)" hint="séparés par des virgules">
          <input
            className={inputCls}
            value={draft.seo_keywords_en ?? ""}
            onChange={(e) => set("seo_keywords_en", e.target.value)}
          />
        </Field>
        <ImageField
          label="Image de partage (réseaux sociaux)"
          folder="seo"
          value={draft.og_image_url}
          onChange={(u) => set("og_image_url", u)}
        />
        <Field label="Texte d'introduction de la page Contact">
          <textarea
            rows={3}
            className={inputCls}
            value={draft.contact_intro ?? ""}
            onChange={(e) => set("contact_intro", e.target.value)}
          />
        </Field>
        <Field label="Texte d'introduction de la page Contact (anglais)">
          <textarea
            rows={3}
            className={inputCls}
            value={draft.contact_intro_en ?? ""}
            onChange={(e) => set("contact_intro_en", e.target.value)}
          />
        </Field>
        <label className="flex items-center gap-3 text-sm">
          <Switch checked={draft.show_phone} onCheckedChange={(v) => set("show_phone", v)} />
          Afficher mon téléphone sur la page Contact
        </label>
        <label className="flex items-center gap-3 text-sm">
          <Switch
            checked={draft.show_cv_button}
            onCheckedChange={(v) => set("show_cv_button", v)}
          />
          Afficher le bouton « Mon CV » dans le menu
        </label>
      </div>
      <SaveBar pending={save.isPending} />
    </form>
  );
}

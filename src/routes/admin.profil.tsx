import { createFileRoute } from "@tanstack/react-router";
import { useSingleton, SaveBar } from "@/components/admin/SingletonForm";
import { AdminTitle, Field, ImageField, inputCls } from "@/components/admin/fields";
import { Switch } from "@/components/ui/switch";
import { PROFESSIONAL_STATUSES, type Profile } from "@/lib/types";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/admin/profil")({ component: ProfileAdmin });

const TEXT: [keyof Profile, string][] = [
  ["full_name", "Nom"],
  ["job_title", "Fonction"],
  ["job_title_en", "Fonction (anglais)"],
  ["location", "Localisation"],
  ["location_en", "Localisation (anglais)"],
];
const LONG: [keyof Profile, string, string?][] = [
  ["tagline", "Accroche", "phrase principale de l'accueil"], ["short_bio", "Courte présentation", "accueil"],
  ["about_intro", "Introduction", "page À propos"], ["about_journey", "Mon parcours"], ["about_vision", "Ma vision du digital"],
  ["about_motivation", "Ma motivation"], ["about_values", "Mes valeurs"], ["about_goals", "Mes objectifs"],
  ["tagline_en", "Accroche (anglais)"], ["short_bio_en", "Courte présentation (anglais)"],
  ["about_intro_en", "Introduction (anglais)"], ["about_journey_en", "Mon parcours (anglais)"],
  ["about_vision_en", "Ma vision du digital (anglais)"], ["about_motivation_en", "Ma motivation (anglais)"],
  ["about_values_en", "Mes valeurs (anglais)"], ["about_goals_en", "Mes objectifs (anglais)"],
];

function ProfileAdmin() {
  const { t } = useI18n();
  const { draft, setDraft, save, isLoading, error } = useSingleton<Profile>("profiles", "profile");
  if (isLoading || !draft) return <p className="text-sm text-muted-foreground">{error ? error.message : "Chargement…"}</p>;
  const set = (k: keyof Profile, v: unknown) => setDraft({ ...draft, [k]: v });
  return (
    <form onSubmit={(e) => { e.preventDefault(); const { cv_url: _a, cv_path: _b, cv_path_en: _bEn, cv_visible: _c, cv_updated_at: _d, cv_updated_at_en: _dEn, ...rest } = draft; save.mutate(rest); }}>
      <AdminTitle title="Mon profil" />
      <div className="space-y-8 rounded-lg border border-border bg-card p-6">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <ImageField label="Photo de profil" folder="profil" value={draft.photo_url} onChange={(u) => set("photo_url", u)} />
          <ImageField label="Deuxième photo de l'accueil" folder="profil" value={draft.hero_photo_2_url} onChange={(u) => set("hero_photo_2_url", u)} />
          <ImageField label="Photo page À propos" folder="profil" value={draft.about_photo_url} onChange={(u) => set("about_photo_url", u)} />
          <ImageField label="Logo du site" folder="profil" value={draft.logo_url} onChange={(u) => set("logo_url", u)} fit="contain" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {TEXT.map(([k, l]) => <Field key={k} label={l}><input className={inputCls} value={String(draft[k] ?? "")} onChange={(e) => set(k, e.target.value)} /></Field>)}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Statut professionnel">
            <select
              className={inputCls}
              value={draft.professional_status ?? ""}
              onChange={(e) => {
                const status = PROFESSIONAL_STATUSES.find(
                  (candidate) => candidate === e.currentTarget.value,
                );
                set("professional_status", status ?? null);
              }}
            >
              <option value="">Aucun statut</option>
              {PROFESSIONAL_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t.home.professionalStatus[status]}
                </option>
              ))}
            </select>
          </Field>
          <label className="flex items-center gap-3 pt-6 text-sm">
            <Switch
              checked={draft.professional_status_visible ?? false}
              onCheckedChange={(visible) => set("professional_status_visible", visible)}
              aria-label="Afficher le badge de statut"
            />
            <span>Afficher le badge sur la page d’accueil</span>
          </label>
        </div>
        {LONG.map(([k, l, h]) => <Field key={k} label={l} {...(h ? { hint: h } : {})}><textarea rows={k === "tagline" ? 2 : 4} className={inputCls} value={String(draft[k] ?? "")} onChange={(e) => set(k, e.target.value)} /></Field>)}
        <p className="text-xs text-muted-foreground">Astuce : laissez une ligne vide entre deux paragraphes.</p>
      </div>
      <SaveBar pending={save.isPending} />
    </form>
  );
}

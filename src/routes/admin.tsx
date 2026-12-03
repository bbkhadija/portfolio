import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import {
  BookOpen,
  ChartNoAxesColumnIncreasing,
  FileText,
  FolderKanban,
  GraduationCap,
  Award,
  Home,
  Image,
  Inbox,
  LogOut,
  Mail,
  Moon,
  Settings,
  Share2,
  Sparkles,
  Sun,
  User,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { inputCls, primaryBtn } from "@/components/admin/fields";
import { useTheme } from "@/lib/theme";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Administration — Kadidiatou Souaré" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminLayout,
});

const NAV = [
  { to: "/admin", label: "Tableau de bord", icon: Home },
  { to: "/admin/profil", label: "Profil", icon: User },
  { to: "/admin/competences", label: "Compétences", icon: Sparkles },
  { to: "/admin/outils", label: "Outils", icon: Wrench },
  { to: "/admin/projets", label: "Projets", icon: FolderKanban },
  { to: "/admin/realisations", label: "Réalisations", icon: Image },
  { to: "/admin/parcours", label: "Parcours", icon: GraduationCap },
  { to: "/admin/certifications", label: "Certifications", icon: Award },
  { to: "/admin/ressources", label: "Cours et ressources", icon: BookOpen },
  { to: "/admin/cv", label: "CV", icon: FileText },
  { to: "/admin/messages", label: "Messages", icon: Inbox },
  { to: "/admin/statistiques", label: "Statistiques", icon: ChartNoAxesColumnIncreasing },
  { to: "/admin/contact", label: "Contact", icon: Mail },
  { to: "/admin/reseaux", label: "Réseaux sociaux", icon: Share2 },
  { to: "/admin/parametres", label: "Paramètres", icon: Settings },
] as const;

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-muted px-5">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-8 shadow-card">
        {children}
      </div>
    </div>
  );
}

function AdminLayout() {
  const { loading, session, isAdmin } = useAdminAuth();
  const { theme, toggleTheme } = useTheme();
  if (!isSupabaseConfigured)
    return (
      <Centered>
        <h1 className="font-display text-3xl">Administration</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          La base de données n'est pas encore connectée. Dès que l'adresse et la clé publique
          Supabase seront renseignées, la connexion sera disponible ici.
        </p>
      </Centered>
    );
  if (loading)
    return (
      <Centered>
        <p className="text-sm text-muted-foreground">Vérification de la session…</p>
      </Centered>
    );
  if (!session) return <LoginForm />;
  if (!isAdmin)
    return (
      <Centered>
        <h1 className="font-display text-3xl">Accès refusé</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Ce compte n'a pas les droits d'administration.
        </p>
        <button
          type="button"
          className={`${primaryBtn} mt-6`}
          onClick={() => void getSupabase()?.auth.signOut()}
        >
          Se déconnecter
        </button>
      </Centered>
    );

  return (
    <div className="min-h-screen bg-muted md:grid md:grid-cols-[240px_1fr]">
      <aside className="border-b border-border bg-sidebar md:sticky md:top-0 md:h-screen md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-5 py-5">
          <Link to="/" className="font-display text-xl">
            K. Souaré
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Activer le mode clair" : "Activer le mode sombre"}
              aria-pressed={theme === "dark"}
              className="grid h-9 w-9 place-items-center rounded-full border border-border text-sidebar-foreground/75 hover:bg-sidebar-accent"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <span className="text-[10px] font-semibold uppercase tracking-widest text-accent">
              Admin
            </span>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:overflow-visible">
          {NAV.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: to === "/admin" }}
              className="flex shrink-0 items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/75 hover:bg-sidebar-accent data-[status=active]:bg-sidebar-accent data-[status=active]:font-semibold data-[status=active]:text-sidebar-foreground"
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          ))}
          <button
            type="button"
            onClick={() => void getSupabase()?.auth.signOut()}
            className="flex shrink-0 items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-sidebar-foreground/75 hover:bg-sidebar-accent md:mt-4"
          >
            <LogOut className="h-4 w-4" />
            Déconnexion
          </button>
        </nav>
      </aside>
      <div className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-10">
        <Outlet />
      </div>
    </div>
  );
}

function LoginForm() {
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") ?? "").trim();
    const password = String(fd.get("password") ?? "");
    const sb = getSupabase();
    if (!sb) return;
    setError(null);
    if (!email) {
      setError("Indiquez votre adresse e-mail.");
      return;
    }
    setBusy(true);
    if (mode === "forgot") {
      const { error } = await sb.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reinitialiser-mot-de-passe`,
      });
      setBusy(false);
      if (error) setError("Envoi impossible. Réessayez plus tard.");
      else {
        toast.success("Si ce compte existe, un e-mail de réinitialisation vient d'être envoyé.");
        setMode("login");
      }
      return;
    }
    const { error } = await sb.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error)
      setError(
        error.message.toLowerCase().includes("invalid")
          ? "E-mail ou mot de passe incorrect."
          : "Connexion impossible. Réessayez.",
      );
  }

  return (
    <Centered>
      <p className="eyebrow">Espace privé</p>
      <h1 className="mt-2 font-display text-3xl">
        {mode === "login" ? "Connexion" : "Mot de passe oublié"}
      </h1>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm font-medium">
          Adresse e-mail
          <input name="email" type="email" autoComplete="email" className={`${inputCls} mt-1.5`} />
        </label>
        {mode === "login" && (
          <label className="block text-sm font-medium">
            Mot de passe
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              className={`${inputCls} mt-1.5`}
            />
          </label>
        )}
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={`${primaryBtn} w-full justify-center`}>
          {busy ? "Patientez…" : mode === "login" ? "Se connecter" : "Recevoir le lien"}
        </button>
      </form>
      <button
        type="button"
        onClick={() => {
          setMode(mode === "login" ? "forgot" : "login");
          setError(null);
        }}
        className="mt-4 text-sm text-accent hover:underline"
      >
        {mode === "login" ? "Mot de passe oublié ?" : "Retour à la connexion"}
      </button>
    </Centered>
  );
}

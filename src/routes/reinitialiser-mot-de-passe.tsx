import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { getSupabase } from "@/lib/supabase";
import { inputCls, primaryBtn } from "@/components/admin/fields";

export const Route = createFileRoute("/reinitialiser-mot-de-passe")({
  ssr: false,
  head: () => ({ meta: [{ title: "Nouveau mot de passe — Kadidiatou Souaré" }, { name: "robots", content: "noindex" }] }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    if (window.location.hash.includes("type=recovery")) setReady(true);
    const { data } = sb.auth.onAuthStateChange((event) => { if (event === "PASSWORD_RECOVERY") setReady(true); });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const pw = String(fd.get("password") ?? "");
    if (pw.length < 8) { setError("8 caractères minimum."); return; }
    if (pw !== fd.get("confirm")) { setError("Les deux mots de passe ne correspondent pas."); return; }
    const { error } = await getSupabase()!.auth.updateUser({ password: pw });
    if (error) { setError("Mise à jour impossible. Le lien a peut-être expiré."); return; }
    toast.success("Mot de passe mis à jour.");
    void navigate({ to: "/admin" });
  }

  return (
    <div className="mx-auto max-w-md px-5 py-24">
      <h1 className="font-display text-4xl">Nouveau mot de passe</h1>
      {!ready ? <p className="mt-4 text-muted-foreground">Ouvrez cette page depuis le lien reçu par e-mail.</p> : (
        <form onSubmit={submit} className="mt-8 space-y-4">
          <label className="block text-sm font-medium">Nouveau mot de passe<input name="password" type="password" autoComplete="new-password" className={`${inputCls} mt-1.5`} /></label>
          <label className="block text-sm font-medium">Confirmation<input name="confirm" type="password" autoComplete="new-password" className={`${inputCls} mt-1.5`} /></label>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <button type="submit" className={primaryBtn}>Enregistrer</button>
        </form>
      )}
    </div>
  );
}

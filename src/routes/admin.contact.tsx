import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AdminTitle, Field, inputCls, primaryBtn } from "@/components/admin/fields";
import { SaveBar, useSingleton } from "@/components/admin/SingletonForm";
import { requireSupabase } from "@/lib/supabase";
import type { Profile } from "@/lib/types";

type LinkedInRow = { id: string; label: string; url: string; sort_order: number };

export const Route = createFileRoute("/admin/contact")({ component: ContactAdmin });

function ContactAdmin() {
  const queryClient = useQueryClient();
  const { draft, setDraft, save, isLoading, error } = useSingleton<Profile>("profiles", "profile");
  const linkedinQuery = useQuery({
    queryKey: ["admin", "contact-linkedin"],
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from("social_links")
        .select("id,label,url,sort_order")
        .ilike("label", "%linkedin%")
        .order("sort_order");
      if (error) throw new Error(error.message);
      return (data ?? []) as LinkedInRow[];
    },
  });
  const [linkedinUrl, setLinkedinUrl] = useState("");

  useEffect(() => {
    setLinkedinUrl(linkedinQuery.data?.[0]?.url ?? "");
  }, [linkedinQuery.data]);

  const saveLinkedIn = useMutation({
    mutationFn: async (value: string) => {
      const url = value.trim();
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(url);
      } catch {
        throw new Error("Indiquez une URL LinkedIn valide.");
      }
      const hostname = parsedUrl.hostname.toLowerCase();
      if (
        parsedUrl.protocol !== "https:" ||
        (hostname !== "linkedin.com" && !hostname.endsWith(".linkedin.com"))
      ) {
        throw new Error("Le lien doit pointer vers https://www.linkedin.com.");
      }

      const supabase = requireSupabase();
      const { data: existingLinks, error: existingError } = await supabase
        .from("social_links")
        .select("id")
        .ilike("label", "%linkedin%")
        .order("sort_order");
      if (existingError) throw new Error(existingError.message);

      const existingLink = existingLinks?.[0];
      if (existingLink) {
        const { error: updateError } = await supabase
          .from("social_links")
          .update({ url, published: true })
          .eq("id", existingLink.id);
        if (updateError) throw new Error(updateError.message);
      } else {
        const { data: lastLink, error: orderError } = await supabase
          .from("social_links")
          .select("sort_order")
          .order("sort_order", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (orderError) throw new Error(orderError.message);

        const { error: insertError } = await supabase.from("social_links").insert({
          label: "LinkedIn",
          url,
          sort_order: ((lastLink as { sort_order: number } | null)?.sort_order ?? 0) + 1,
          published: true,
        });
        if (insertError) throw new Error(insertError.message);
      }
    },
    onSuccess: () => {
      toast.success("Lien LinkedIn enregistré.");
      void queryClient.invalidateQueries({ queryKey: ["admin", "contact-linkedin"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "social_links"] });
      void queryClient.invalidateQueries({ queryKey: ["social_links"] });
    },
    onError: (saveError) => toast.error(`Enregistrement impossible : ${saveError.message}`),
  });

  if (isLoading || !draft) {
    return <p className="text-sm text-muted-foreground">{error ? error.message : "Chargement…"}</p>;
  }

  return (
    <div>
      <AdminTitle title="Contact" />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate({ email: draft.email, phone: draft.phone });
        }}
      >
        <section className="space-y-6 rounded-lg border border-border bg-card p-6">
          <div>
            <h2 className="font-display text-2xl">Coordonnées personnelles</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              L’adresse e-mail est affichée sur le site. Le téléphone reste soumis au réglage de
              visibilité de la page Contact.
            </p>
          </div>
          <Field label="Adresse e-mail">
            <input
              type="email"
              autoComplete="email"
              className={inputCls}
              value={draft.email ?? ""}
              onChange={(event) => setDraft({ ...draft, email: event.target.value })}
            />
          </Field>
          <Field label="Numéro de téléphone">
            <input
              type="tel"
              autoComplete="tel"
              className={inputCls}
              value={draft.phone ?? ""}
              onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
            />
          </Field>
        </section>
        <SaveBar pending={save.isPending} />
      </form>

      <section className="mt-10 space-y-6 rounded-lg border border-border bg-card p-6">
        <div>
          <h2 className="font-display text-2xl">LinkedIn</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Ce lien est enregistré dans les réseaux sociaux et publié sur le site.
          </p>
        </div>
        {(linkedinQuery.data?.length ?? 0) > 1 && (
          <p className="text-sm text-muted-foreground" role="status">
            Plusieurs entrées LinkedIn existent. Cette rubrique met à jour la première; les autres
            restent gérables dans « Réseaux sociaux ».
          </p>
        )}
        {linkedinQuery.isLoading && (
          <p className="text-sm text-muted-foreground">Chargement du lien LinkedIn…</p>
        )}
        {linkedinQuery.error && (
          <p className="text-sm text-destructive" role="alert">
            {linkedinQuery.error.message}
          </p>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            saveLinkedIn.mutate(linkedinUrl);
          }}
          className="space-y-4"
        >
          <Field label="URL LinkedIn">
            <input
              type="url"
              required
              className={inputCls}
              placeholder="https://www.linkedin.com/in/…"
              value={linkedinUrl}
              onChange={(event) => setLinkedinUrl(event.target.value)}
            />
          </Field>
          <button type="submit" disabled={saveLinkedIn.isPending} className={primaryBtn}>
            {saveLinkedIn.isPending ? "Enregistrement…" : "Enregistrer le lien"}
          </button>
        </form>
      </section>
    </div>
  );
}

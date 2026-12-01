import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { requireSupabase } from "@/lib/supabase";
import { TOOLS_CATEGORY } from "@/lib/types";

export const Route = createFileRoute("/admin/")({ component: Dashboard });

async function count(
  table: string,
  filter?: { column: string; operator: "eq" | "neq"; value: string | boolean },
) {
  let q = requireSupabase().from(table).select("id", { count: "exact", head: true });
  if (filter?.operator === "eq") q = q.eq(filter.column, filter.value);
  if (filter?.operator === "neq") q = q.neq(filter.column, filter.value);
  const { count: c } = await q;
  return c ?? 0;
}

function Dashboard() {
  const { data } = useQuery({
    queryKey: ["admin", "stats"],
    queryFn: async () => {
      const [projects, published, skills, tools, educations, messages, unread] = await Promise.all([
        count("projects"),
        count("projects", { column: "published", operator: "eq", value: true }),
        count("skills", { column: "category", operator: "neq", value: TOOLS_CATEGORY }),
        count("skills", { column: "category", operator: "eq", value: TOOLS_CATEGORY }),
        count("educations"),
        count("contact_messages"),
        count("contact_messages", { column: "is_read", operator: "eq", value: false }),
      ]);
      return { projects, published, skills, tools, educations, messages, unread };
    },
  });
  const cards = [
    { label: "Projets", value: data?.projects, to: "/admin/projets" },
    { label: "Projets publiés", value: data?.published, to: "/admin/projets" },
    { label: "Compétences", value: data?.skills, to: "/admin/competences" },
    { label: "Outils", value: data?.tools, to: "/admin/outils" },
    { label: "Formations", value: data?.educations, to: "/admin/parcours" },
    { label: "Messages reçus", value: data?.messages, to: "/admin/messages" },
    { label: "Messages non lus", value: data?.unread, to: "/admin/messages" },
  ] as const;
  return (
    <div>
      <h1 className="font-display text-4xl">Bonjour Kadidiatou</h1>
      <p className="mt-2 text-muted-foreground">Voici l'état de ton portfolio.</p>
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <Link
            key={c.label}
            to={c.to}
            className="rounded-lg border border-border bg-card p-6 transition-colors hover:border-accent"
          >
            <p className="text-sm text-muted-foreground">{c.label}</p>
            <p className="mt-2 font-display text-5xl">{c.value ?? "–"}</p>
          </Link>
        ))}
      </div>
      <div className="mt-10 flex flex-wrap gap-3 text-sm">
        <Link
          to="/admin/projets"
          className="rounded-md bg-primary px-4 py-2.5 font-semibold text-primary-foreground"
        >
          Gérer les projets
        </Link>
        <Link to="/admin/profil" className="rounded-md border border-border px-4 py-2.5">
          Modifier mon profil
        </Link>
        <Link to="/admin/cv" className="rounded-md border border-border px-4 py-2.5">
          Mettre à jour mon CV
        </Link>
        <Link to="/" className="rounded-md border border-border px-4 py-2.5">
          Voir le site
        </Link>
      </div>
    </div>
  );
}

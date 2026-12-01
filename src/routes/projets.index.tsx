import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { projectsQuery } from "@/lib/queries";
import { EmptyState, PageIntro, ProjectCard, pageHead } from "@/components/site/ui";
import { useI18n, useLocalizedMeta, localizedText } from "@/lib/i18n";

export const Route = createFileRoute("/projets/")({
  validateSearch: (search: Record<string, unknown>): { categorie?: string } => {
    const c = search["categorie"];
    return typeof c === "string" && c ? { categorie: c } : {};
  },
  head: () => pageHead("Projets", "Mes réalisations : identités visuelles, communication digitale, montage vidéo et projets académiques."),
  loader: ({ context }) => context.queryClient.ensureQueryData(projectsQuery),
  component: Projects,
});

function Projects() {
  const { language, t } = useI18n();
  const { data } = useSuspenseQuery(projectsQuery);
  useLocalizedMeta(t.projects.metaTitle, t.projects.metaDescription);
  const { categorie } = Route.useSearch();
  const categories = [...new Set(data.map((p) => p.category))];
  const shown = categorie ? data.filter((p) => p.category === categorie) : data;
  const chip = "rounded-full border px-4 py-2 text-sm transition-colors";
  return (
    <>
      <PageIntro eyebrow={t.projects.eyebrow} title={<>{t.projects.title}</>}>
        <p>{t.projects.description}</p>
      </PageIntro>
      <section className="mx-auto max-w-6xl px-5 sm:px-8">
        {categories.length > 1 && (
          <div className="mb-12 flex flex-wrap gap-2" role="group" aria-label={t.projects.filterLabel}>
            <Link to="/projets" search={{}} className={`${chip} ${!categorie ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-foreground"}`}>{t.projects.all}</Link>
            {categories.map((c) => (
              <Link key={c} to="/projets" search={{ categorie: c }} className={`${chip} ${categorie === c ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-foreground"}`}>{localizedText(c, data.find((project) => project.category === c)?.category_en, language)}</Link>
            ))}
          </div>
        )}
        {shown.length === 0 ? <EmptyState>{t.projects.empty}</EmptyState> : (
          <div className="grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((p, i) => <ProjectCard key={p.id} project={p} index={i} />)}
          </div>
        )}
      </section>
    </>
  );
}

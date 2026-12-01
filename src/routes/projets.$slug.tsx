import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { projectImagesQuery, projectsQuery } from "@/lib/queries";
import { EmptyState, Paragraphs, ProjectCard, ProjectCover } from "@/components/site/ui";
import { localizedText, projectTypeLabel, useI18n, useLocalizedMeta } from "@/lib/i18n";

export const Route = createFileRoute("/projets/$slug")({
  loader: async ({ context: { queryClient }, params }) => {
    const projects = await queryClient.ensureQueryData(projectsQuery);
    const project = projects.find((p) => p.slug === params.slug);
    if (!project) throw notFound();
    await queryClient.ensureQueryData(projectImagesQuery(project.id));
    return { title: project.title, description: project.short_description, cover: project.cover_url };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Projet — Kadidiatou Souaré" }, { name: "robots", content: "noindex" }] };
    const title = `${loaderData.title} — Kadidiatou Souaré`;
    const desc = loaderData.description ?? `Découvrez le projet ${loaderData.title}.`;
    const meta = [
      { title }, { name: "description", content: desc }, { property: "og:title", content: title },
      { property: "og:description", content: desc }, { property: "og:type", content: "article" }, { name: "twitter:card", content: "summary_large_image" },
    ];
    if (loaderData.cover?.startsWith("https://")) meta.push({ property: "og:image", content: loaderData.cover }, { name: "twitter:image", content: loaderData.cover });
    return { meta };
  },
  component: ProjectPage,
  notFoundComponent: () => <ProjectNotFound />,
  errorComponent: () => <ProjectLoadError />,
});

function ProjectNotFound() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-xl px-5 py-32 text-center">
      <h1 className="font-display text-4xl">{t.projectDetail.notFound}</h1>
      <Link to="/projets" className="mt-6 inline-block text-accent underline">{t.projectDetail.allProjects}</Link>
    </div>
  );
}

function ProjectLoadError() {
  const { t } = useI18n();
  return <div className="mx-auto max-w-xl px-5 py-32 text-center">{t.common.projectLoadError}</div>;
}

function ProjectPage() {
  const { language, t } = useI18n();
  const { slug } = Route.useParams();
  const { data: projects } = useSuspenseQuery(projectsQuery);
  const project = projects.find((p) => p.slug === slug)!;
  const { data: images } = useSuspenseQuery(projectImagesQuery(project.id));
  const similar = projects.filter((p) => p.id !== project.id && p.category === project.category).slice(0, 3);
  const title = localizedText(project.title, project.title_en, language);
  const category = localizedText(project.category, project.category_en, language);
  const period = localizedText(project.period, project.period_en, language);
  const tools = localizedText(project.tools, project.tools_en, language);
  const shortDescription = localizedText(project.short_description, project.short_description_en, language);
  useLocalizedMeta(title, shortDescription || t.projectDetail.metaFallback.replace("{title}", title), project.cover_url);
  const sections = [
    [t.projectDetail.presentation, localizedText(project.presentation, project.presentation_en, language)],
    [t.projectDetail.context, localizedText(project.context, project.context_en, language)],
    [t.projectDetail.problem, localizedText(project.problem, project.problem_en, language)],
    [t.projectDetail.objectives, localizedText(project.objectives, project.objectives_en, language)],
    [t.projectDetail.role, localizedText(project.role, project.role_en, language)],
    [t.projectDetail.approach, localizedText(project.approach, project.approach_en, language)],
    [t.projectDetail.achievements, localizedText(project.achievements, project.achievements_en, language)],
    [t.projectDetail.results, localizedText(project.results, project.results_en, language)],
  ].filter((s): s is [string, string] => Boolean(s[1]));

  return (
    <article>
      <header className="mx-auto max-w-6xl px-5 pt-12 sm:px-8">
        <Link to="/projets" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> {t.projectDetail.allProjects}</Link>
        <p className="eyebrow mt-10">{category}</p>
        <h1 className="mt-4 max-w-4xl font-display text-5xl leading-[1.03] tracking-tight sm:text-7xl">{title}</h1>
        <dl className="mt-10 grid grid-cols-2 gap-6 border-y border-border py-6 text-sm sm:grid-cols-4">
          <div><dt className="text-muted-foreground">{t.projectDetail.type}</dt><dd className="mt-1 font-semibold">{projectTypeLabel(project.project_type, language)}</dd></div>
          <div><dt className="text-muted-foreground">{t.projectDetail.category}</dt><dd className="mt-1 font-semibold">{category}</dd></div>
          {period && <div><dt className="text-muted-foreground">{t.projectDetail.period}</dt><dd className="mt-1 font-semibold">{period}</dd></div>}
          {tools && <div><dt className="text-muted-foreground">{t.projectDetail.tools}</dt><dd className="mt-1 font-semibold">{tools}</dd></div>}
        </dl>
      </header>
      <div className="mx-auto mt-10 max-w-6xl px-5 sm:px-8">
        <div className="aspect-[16/9] overflow-hidden rounded-lg border border-border"><ProjectCover project={project} /></div>
      </div>
      {project.slug === "clip-setane" && <SetaneVideo />}
      <div className="mx-auto mt-16 max-w-3xl space-y-12 px-5 sm:px-8">
        {shortDescription && <p className="text-2xl leading-snug">{shortDescription}</p>}
        {sections.length === 0 && !shortDescription && <EmptyState>{t.projectDetail.empty}</EmptyState>}
        {sections.map(([t, v]) => (
          <section key={t}>
            <h2 className="eyebrow">{t}</h2>
            <Paragraphs text={v} className="mt-3 text-lg leading-relaxed" />
          </section>
        ))}
        {project.external_url && (
          <a href={project.external_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">{t.projectDetail.external} <ExternalLink className="h-4 w-4" /></a>
        )}
      </div>
      {images.length > 0 && (
        <section className="mx-auto mt-20 max-w-6xl px-5 sm:px-8">
          <h2 className="eyebrow mb-6">{t.projectDetail.gallery}</h2>
          <div className="columns-1 gap-6 sm:columns-2">
            {images.map((img) => <img key={img.id} src={img.url} alt={localizedText(img.alt, img.alt_en, language) || title} loading="lazy" className="mb-6 w-full rounded-lg border border-border" />)}
          </div>
        </section>
      )}
      {similar.length > 0 && (
        <section className="mx-auto mt-24 max-w-6xl px-5 sm:px-8">
          <h2 className="mb-10 font-display text-3xl">{t.projectDetail.similar}</h2>
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">{similar.map((p, i) => <ProjectCard key={p.id} project={p} index={i} />)}</div>
        </section>
      )}
    </article>
  );
}

function SetaneVideo() {
  const { t } = useI18n();
  return (
    <section className="mx-auto mt-12 max-w-6xl px-5 sm:px-8" aria-label={t.projectDetail.setaneAria}>
      <a
        href="https://www.youtube.com/watch?v=QPxO7mEBbzI"
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-transform hover:scale-[1.02] active:scale-[0.98]"
      >
        {t.projectDetail.setaneVideo} <ExternalLink className="h-4 w-4" aria-hidden="true" />
      </a>
    </section>
  );
}

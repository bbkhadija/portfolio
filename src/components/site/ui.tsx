import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { Project } from "@/lib/types";
import { ArrowUpRight } from "lucide-react";
import { localizedText, projectTypeLabel, useI18n } from "@/lib/i18n";
import { trackAnalyticsClick } from "@/lib/analytics";

export function PageIntro({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="mx-auto max-w-6xl px-5 pb-12 pt-16 sm:px-8 sm:pt-24">
      <p className="eyebrow animate-rise">{eyebrow}</p>
      <h1 className="mt-4 max-w-4xl animate-rise font-display text-5xl leading-[1.02] tracking-tight sm:text-7xl">
        {title}
      </h1>
      {children && (
        <div className="mt-6 max-w-2xl animate-rise text-lg leading-relaxed text-muted-foreground">
          {children}
        </div>
      )}
    </section>
  );
}

export function SectionHeading({
  index,
  eyebrow,
  title,
  action,
}: {
  index: string;
  eyebrow: string;
  title: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-10 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-6 border-b border-border pb-6">
      <div className="min-w-0">
        <p className="eyebrow">
          <span className="text-muted-foreground">{index} — </span>
          {eyebrow}
        </p>
        <h2 className="mt-3 font-display text-4xl leading-tight tracking-tight sm:text-5xl">
          {title}
        </h2>
      </div>
      {action}
    </div>
  );
}

export function Monogram({ name, className = "" }: { name: string; className?: string }) {
  const { language } = useI18n();
  const initials = name
    .split(/\s+/)
    .map((p) => p[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div
      className={`relative grid place-items-center overflow-hidden bg-secondary ${className}`}
      role="img"
      aria-label={`${language === "fr" ? "Initiales de" : "Initials for"} ${name}`}
    >
      <span className="font-display text-[7rem] italic leading-none text-primary/80">
        {initials}
      </span>
      <span className="absolute inset-4 rounded-[inherit] border border-primary/15" />
    </div>
  );
}

export function ProjectCover({
  project,
  className = "",
}: {
  project: Project;
  className?: string;
}) {
  const { language } = useI18n();
  const title = localizedText(project.title, project.title_en, language);
  const category = localizedText(project.category, project.category_en, language);
  if (project.cover_url) {
    return (
      <img
        src={project.cover_url}
        alt={`${language === "fr" ? "Couverture du projet" : "Project cover"} ${title}`}
        loading="lazy"
        className={`h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03] ${className}`}
      />
    );
  }
  return (
    <div className={`flex h-full w-full flex-col justify-between bg-secondary p-6 ${className}`}>
      <span className="eyebrow">{category}</span>
      <span className="font-display text-3xl leading-tight text-primary/85">{title}</span>
    </div>
  );
}

export function ProjectCard({ project, index }: { project: Project; index: number }) {
  const { language, t } = useI18n();
  const title = localizedText(project.title, project.title_en, language);
  const category = localizedText(project.category, project.category_en, language);
  const period = localizedText(project.period, project.period_en, language);
  const description = localizedText(project.short_description, project.short_description_en, language);
  return (
    <article className="project-card group rounded-xl border border-border bg-background p-3 transition-all duration-300 hover:-translate-y-1 hover:border-accent/50 hover:shadow-card active:scale-[0.99] sm:p-4">
      <Link
        to="/projets/$slug"
        params={{ slug: project.slug }}
        onClick={() => trackAnalyticsClick("project", project.slug)}
        className="block"
      >
        <div className="aspect-[4/3] overflow-hidden rounded-lg border border-border/70">
          <ProjectCover project={project} />
        </div>
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4 px-1 pb-1">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">
              {String(index + 1).padStart(2, "0")} · {category}
              {period ? ` · ${period}` : ""}
            </p>
            <h3 className="mt-1.5 text-lg font-semibold leading-snug">{title}</h3>
            {description && (
              <p className="mt-2 line-clamp-2 text-sm text-muted-foreground transition-colors duration-200 group-hover:text-foreground">
                {description}
              </p>
            )}
            <p className="mt-3 text-xs text-muted-foreground">
              {projectTypeLabel(project.project_type, language)}
            </p>
            <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
              {t.common.viewProject}{" "}
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

export function Paragraphs({ text, className = "" }: { text: string | null; className?: string }) {
  if (!text) return null;
  return (
    <div className={`space-y-4 ${className}`}>
      {text.split(/\n{2,}/).map((p, i) => (
        <p key={i} className="whitespace-pre-line">
          {p}
        </p>
      ))}
    </div>
  );
}

export const pageHead = (title: string, description: string) => ({
  meta: [
    { title: `${title} — Kadidiatou Souaré` },
    { name: "description", content: description },
    { property: "og:title", content: `${title} — Kadidiatou Souaré` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ],
});

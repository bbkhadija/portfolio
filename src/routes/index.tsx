import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";
import { ContactForm } from "@/components/site/ContactForm";
import { HeroPortraitCarousel } from "@/components/site/HeroPortraitCarousel";
import { ProfessionalStatusBadge } from "@/components/site/ProfessionalStatusBadge";
import { EmptyState, Monogram, Paragraphs, SectionHeading, pageHead } from "@/components/site/ui";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  achievementsQuery,
  certificationsQuery,
  educationsQuery,
  experiencesQuery,
  profileQuery,
  projectsQuery,
  settingsQuery,
  skillsQuery,
  socialQuery,
} from "@/lib/queries";
import type { PortfolioAchievement, Project } from "@/lib/types";
import { getPortfolioSkillGroups } from "@/lib/skills";
import { getPortfolioTools } from "@/lib/tools";
import { getSocialPlatform } from "@/lib/social";
import { trackAnalyticsClick } from "@/lib/analytics";
import { ToolsGrid } from "@/components/site/ToolsGrid";
import {
  experienceKindLabel,
  localizedText,
  localizeSkill,
  projectTypeLabel,
  useI18n,
  useLocalizedMeta,
} from "@/lib/i18n";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead(
      "Référente Digitale",
      "Découvrez le portfolio de Kadidiatou Souaré, Référente Digitale : stratégie, communication, design et création de contenu.",
    ),
  loader: ({ context: { queryClient: q } }) =>
    Promise.all([
      q.ensureQueryData(profileQuery),
      q.ensureQueryData(settingsQuery),
      q.ensureQueryData(projectsQuery),
      q.ensureQueryData(achievementsQuery),
      q.ensureQueryData(skillsQuery),
      q.ensureQueryData(educationsQuery),
      q.ensureQueryData(certificationsQuery),
      q.ensureQueryData(experiencesQuery),
      q.ensureQueryData(socialQuery),
    ]),
  component: Home,
});

function HomeProjectCard({ project }: { project: Project }) {
  const { language, t } = useI18n();
  const [imageError, setImageError] = useState(false);
  const title = localizedText(project.title, project.title_en, language);
  const typeLabel = projectTypeLabel(project.project_type, language);

  return (
    <article className="project-card group rounded-xl border border-border bg-background p-3 transition-all duration-300 hover:-translate-y-1 hover:border-accent/50 hover:shadow-card active:scale-[0.99] sm:p-4">
      <Link
        to="/projets/$slug"
        params={{ slug: project.slug }}
        onClick={() => trackAnalyticsClick("project", project.slug)}
        className="block"
      >
        <div className="aspect-[4/5] overflow-hidden rounded-lg border border-border/70 bg-card">
          {project.cover_url && !imageError ? (
            <img
              src={project.cover_url}
              alt={`${t.home.projectImagePrefix} ${title}`}
              loading="lazy"
              onError={() => setImageError(true)}
              className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="grid h-full place-items-center border border-dashed border-border text-sm text-muted-foreground">
              {t.home.imagePlaceholder}
            </div>
          )}
        </div>
        <div className="px-1 pb-1 pt-4">
          <p className="text-xs font-medium text-muted-foreground">
            {localizedText(project.category, project.category_en, language)} <span className="px-1 text-accent">·</span> {typeLabel}
          </p>
          <h3 className="mt-2 font-display text-2xl font-medium leading-snug">{title}</h3>
          {localizedText(project.role, project.role_en, language) && <p className="mt-2 text-sm font-medium">{localizedText(project.role, project.role_en, language)}</p>}
          {localizedText(project.short_description, project.short_description_en, language) && (
            <p className="mt-3 line-clamp-4 text-sm leading-6 text-muted-foreground transition-colors duration-200 group-hover:text-foreground">
              {localizedText(project.short_description, project.short_description_en, language)}
            </p>
          )}
        </div>
      </Link>
    </article>
  );
}

function GraphicExercises() {
  const { language, t } = useI18n();
  const { data: achievements } = useSuspenseQuery(achievementsQuery);
  const [selectedImage, setSelectedImage] = useState<{
    src: string;
    title: string;
    alt: string;
  } | null>(null);
  const [showAllPosters, setShowAllPosters] = useState(false);
  const [showAllLogos, setShowAllLogos] = useState(false);
  const posters = achievements.filter((item) => item.category === "Affiche");
  const logos = achievements.filter((item) => item.category === "Logo");

  const renderGallery = (
    items: PortfolioAchievement[],
    label: string,
    showAll: boolean,
    setShowAll: (show: boolean) => void,
    initialCount: number,
    category: "Affiche" | "Logo",
  ) => {
    if (items.length === 0) return null;
    const visibleItems = showAll ? items : items.slice(0, initialCount);
    const isPoster = category === "Affiche";

    return (
      <div className="mt-8">
        <h3 className="font-display text-2xl font-medium sm:text-3xl">{label}</h3>
        <div
          className={`mt-5 grid gap-4 sm:gap-6 ${isPoster ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4" : "grid-cols-2 sm:grid-cols-3"}`}
        >
          {visibleItems.map((item) => {
            const title = localizedText(item.title, item.title_en, language);
            const alt = localizedText(item.alt ?? item.title, item.alt_en, language) || title;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedImage({ src: item.image_url, title, alt })}
                aria-label={`${t.achievements.enlarge} ${title}`}
                className={`group overflow-hidden rounded-lg border border-border bg-card p-2 text-left transition-all duration-300 hover:-translate-y-1 hover:border-accent/50 hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  isPoster ? "aspect-[4/5]" : "aspect-square"
                }`}
              >
                <img
                  src={item.image_url}
                  alt={alt}
                  loading="lazy"
                  className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                />
              </button>
            );
          })}
        </div>
        {items.length > initialCount && (
          <button
            type="button"
            onClick={() => setShowAll(!showAll)}
            className="mt-6 inline-flex min-h-11 items-center rounded-full border border-foreground/25 px-5 py-2 text-sm font-semibold transition-colors hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {showAll ? t.achievements.showLess : t.achievements.showMore}
          </button>
        )}
      </div>
    );
  };

  return (
    <section id="exercices-graphiques" className="scroll-mt-24">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 md:py-28">
        <SectionHeading index="05" eyebrow={t.achievements.metaTitle} title={t.achievements.metaTitle} />
        <p className="max-w-3xl text-base leading-7 text-muted-foreground sm:text-lg">
          {t.achievements.intro}
        </p>
        {achievements.length === 0 ? (
          <EmptyState>{t.common.noAchievements}</EmptyState>
        ) : (
          <>
            {renderGallery(
              posters,
              t.achievements.posters,
              showAllPosters,
              setShowAllPosters,
              4,
              "Affiche",
            )}
            {renderGallery(
              logos,
              t.achievements.logos,
              showAllLogos,
              setShowAllLogos,
              3,
              "Logo",
            )}
          </>
        )}
      </div>
      <Dialog
        open={selectedImage !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedImage(null);
        }}
      >
        <DialogContent
          closeLabel={t.common.close}
          className="max-h-[95vh] w-[calc(100%-2rem)] max-w-5xl overflow-y-auto border-border bg-background p-4 sm:p-6"
        >
          {selectedImage && (
            <>
              <DialogTitle className="pr-10 font-display text-2xl">
                {selectedImage.title}
              </DialogTitle>
              <img
                src={selectedImage.src}
                alt={selectedImage.alt}
                className="mx-auto max-h-[78vh] w-full object-contain"
              />
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function Home() {
  const { language, t } = useI18n();
  const { data: profile } = useSuspenseQuery(profileQuery);
  const [failedPhotos, setFailedPhotos] = useState<string[]>([]);
  const { data: projects } = useSuspenseQuery(projectsQuery);
  const { data: skills } = useSuspenseQuery(skillsQuery);
  const { data: educations } = useSuspenseQuery(educationsQuery);
  const { data: certifications } = useSuspenseQuery(certificationsQuery);
  const { data: experiences } = useSuspenseQuery(experiencesQuery);
  const { data: socials } = useSuspenseQuery(socialQuery);
  const { data: settings } = useSuspenseQuery(settingsQuery);
  const photoSources = [profile.photo_url?.trim(), "/images/Img_khadija.png"].filter(
    (source, index, sources): source is string => Boolean(source) && sources.indexOf(source) === index,
  );
  const photoSource = photoSources.find((source) => !failedPhotos.includes(source));
  const heroPhotoSources = [photoSource, profile.hero_photo_2_url?.trim()]
    .filter(
      (source, index, sources): source is string =>
        typeof source === "string" &&
        source.length > 0 &&
        !failedPhotos.includes(source) &&
        sources.indexOf(source) === index,
    );
  useLocalizedMeta(
    t.home.metaTitle,
    localizedText(settings.seo_description, settings.seo_description_en, language) ||
      t.home.metaDescription,
  );
  const translatedSkills = skills.map((skill) => localizeSkill(skill, language));
  const groups = getPortfolioSkillGroups(translatedSkills);
  const tools = getPortfolioTools(translatedSkills);
  const welcomeProjects = projects.filter(
    (project) => localizedText(project.category, project.category_en, language) === "Welcome",
  );
  const otherProjects = projects.filter(
    (project) => localizedText(project.category, project.category_en, language) !== "Welcome",
  );
  const journey = [
    ...educations.map((item) => ({
      id: item.id,
      title: localizedText(item.title, item.title_en, language),
      meta: [localizedText(item.institution, item.institution_en, language), localizedText(item.period, item.period_en, language)].filter(Boolean).join(" · "),
      kind: t.journey.education,
    })),
    ...certifications.map((item) => ({
      id: item.id,
      title: localizedText(item.title, item.title_en, language),
      meta: [localizedText(item.issuer, item.issuer_en, language), localizedText(item.date_label, item.date_label_en, language)].filter(Boolean).join(" · "),
      kind: t.journey.certifications,
    })),
    ...experiences.map((item) => ({
      id: item.id,
      title: localizedText(item.title, item.title_en, language),
      meta: [localizedText(item.organization, item.organization_en, language), localizedText(item.period, item.period_en, language)].filter(Boolean).join(" · "),
      kind: experienceKindLabel(item.kind, language),
    })),
  ];

  return (
    <>
      <section id="accueil" className="scroll-mt-24 overflow-hidden">
        <div className="mx-auto grid min-h-[min(760px,calc(100svh-5rem))] max-w-6xl items-center gap-12 px-5 py-12 sm:px-8 sm:py-16 md:grid-cols-[1.1fr_0.9fr] md:gap-14 md:py-14 lg:gap-20">
          <div className="animate-rise">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              {t.home.portfolioLabel} <span className="mx-2 text-accent">·</span> 2026
            </p>
            <p className="eyebrow mt-9 sm:mt-12">{t.home.welcome}</p>
            <h1 className="mt-5 max-w-3xl font-display text-[3.6rem] font-medium leading-[0.94] tracking-[-0.045em] sm:text-7xl lg:text-[6.25rem]">
              {t.home.heroPrefix} <span className="text-accent">{profile.full_name}</span>.
            </h1>
            <p className="mt-5 font-display text-2xl italic text-accent sm:text-3xl">
              {localizedText(profile.job_title, profile.job_title_en, language) || t.home.defaultJobTitle}
            </p>
            <ProfessionalStatusBadge
              status={profile.professional_status}
              visible={profile.professional_status_visible}
            />
            <p className="mt-7 max-w-xl text-lg leading-relaxed text-foreground/85 sm:text-xl">
              {localizedText(profile.tagline, profile.tagline_en, language) || t.home.defaultTagline}
            </p>
            <p className="mt-3 max-w-lg text-sm leading-7 text-muted-foreground sm:text-base">
              {localizedText(profile.short_bio, profile.short_bio_en, language) || t.home.defaultBio}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href="#projets"
                className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-all duration-300 hover:-translate-y-0.5 hover:bg-accent hover:text-accent-foreground"
              >
                {t.home.discoverProjects} <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href="#contact"
                className="inline-flex min-h-12 items-center rounded-full border border-foreground/25 px-6 py-3 text-sm font-semibold transition-colors duration-300 hover:border-accent hover:text-accent"
              >
                {t.home.contactMe}
              </a>
            </div>
            <a
              href="#apropos"
              className="mt-9 inline-flex items-center gap-2 text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:text-accent"
            >
              {t.home.scrollToDiscover} <ArrowDown className="h-4 w-4" />
            </a>
          </div>
          <div
            className="animate-rise relative mx-auto w-full max-w-[410px] md:justify-self-end"
            style={{ animationDelay: "120ms" }}
          >
            <div
              className="absolute -bottom-3 -right-3 h-[72%] w-[72%] rounded-br-[5rem] bg-secondary sm:-right-5"
              aria-hidden
            />
            <div
              className="absolute -left-3 top-8 z-10 h-24 w-1 bg-accent sm:-left-5"
              aria-hidden
            />
            <div className="relative aspect-[4/5] overflow-hidden rounded-t-[46%] rounded-b-lg border border-border/70 bg-secondary">
              {heroPhotoSources.length > 0 ? (
                <HeroPortraitCarousel
                  key={heroPhotoSources.join("::")}
                  images={heroPhotoSources}
                  alt={`${t.home.portraitAlt} ${profile.full_name}`}
                  carouselLabel={t.home.portraitCarousel}
                  previousLabel={t.home.previousPortrait}
                  nextLabel={t.home.nextPortrait}
                  slideLabel={(slide) => t.home.portraitSlide.replace("{number}", String(slide))}
                  onImageError={(source) =>
                    setFailedPhotos((failed) =>
                      failed.includes(source) ? failed : [...failed, source],
                    )
                  }
                />
              ) : (
                <Monogram name={profile.full_name} className="h-full w-full" />
              )}
            </div>
            <div className="relative mt-4 flex items-center justify-between gap-4">
              <p className="text-right text-xs font-medium tracking-wide text-muted-foreground">
                {profile.full_name} <span className="text-accent">·</span> {t.home.signature}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="apropos" className="scroll-mt-24 border-y border-border/70 bg-card/45">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 md:py-28">
          <SectionHeading index="01" eyebrow={t.home.aboutEyebrow} title={t.home.aboutTitle} />
          <div className="grid gap-8 md:grid-cols-[0.8fr_1.2fr] md:gap-20">
            <p className="font-display text-3xl italic leading-snug text-muted-foreground sm:text-4xl">
              {t.home.aboutLead}
            </p>
            <div className="text-lg leading-relaxed">
              {localizedText(profile.about_intro, profile.about_intro_en, language) ? (
                <Paragraphs text={localizedText(profile.about_intro, profile.about_intro_en, language)} />
              ) : (
                <p className="text-muted-foreground">
                  {t.home.aboutPlaceholder}
                </p>
              )}
              <Link
                to="/a-propos"
                className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline"
              >
                {t.home.knowMore} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section id="competences" className="scroll-mt-24">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 md:py-28">
          <SectionHeading
            index="02"
            eyebrow={t.home.skillsEyebrow}
            title={t.home.skillsTitle}
          />
          <p className="mb-9 max-w-3xl text-base leading-7 text-muted-foreground sm:text-lg">
            {t.home.skillsDescription}
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {groups.map(({ category, skills: items }, index) => (
              <article
                key={category}
                className="group rounded-xl border border-border bg-card p-6 transition-colors duration-300 hover:border-accent/50 sm:p-8"
              >
                <p className="font-display text-3xl italic text-accent/80">
                  {String(index + 1).padStart(2, "0")}
                </p>
                <h3 className="mt-4 font-display text-xl font-medium leading-snug sm:text-2xl">
                  {category}
                </h3>
                <ul className="mt-5 space-y-3 text-sm text-muted-foreground">
                  {items.slice(0, 2).map((item) => (
                    <li key={item.id} className="flex items-start gap-3">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                      {item.name}
                    </li>
                  ))}
                </ul>
                {items.length > 2 && (
                  <p className="mt-4 text-xs font-medium text-accent">
                    {t.home.moreSkills.replace("{count}", String(items.length - 2))}
                  </p>
                )}
              </article>
            ))}
          </div>
          <Link
            to="/competences"
            className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline"
          >
            {t.home.allSkills} <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <section id="outils" className="scroll-mt-24 border-y border-border/70 bg-card/45">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 md:py-24">
          <SectionHeading index="03" eyebrow={t.home.toolsEyebrow} title={t.home.toolsTitle} />
          <p className="mb-9 max-w-3xl text-base leading-7 text-muted-foreground sm:text-lg">
            {t.home.toolsDescription}
          </p>
          <ToolsGrid tools={tools.slice(0, 8)} />
          <Link
            to="/competences"
            hash="outils"
            className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline"
          >
            {t.home.seeTools.replace("{count}", String(tools.length))} <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <section id="projets" className="scroll-mt-24 border-y border-border/70 bg-card/45">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 md:py-28">
          <SectionHeading
            index="04"
            eyebrow={t.home.projectsEyebrow}
            title={t.home.projectsTitle}
            action={
              <Link
                to="/projets"
                className="hidden items-center gap-2 text-sm font-semibold text-accent hover:underline sm:inline-flex"
              >
                {t.home.allProjects} <ArrowUpRight className="h-4 w-4" />
              </Link>
            }
          />
          {projects.length > 0 ? (
            <>
              {otherProjects.length > 0 && (
                <div className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
                  {otherProjects.map((project) => (
                    <HomeProjectCard key={project.id} project={project} />
                  ))}
                </div>
              )}
              {welcomeProjects.length > 0 && (
                <div className="mt-14 border-t border-border pt-10">
                  <p className="eyebrow">{t.home.teamProject}</p>
                  <h3 className="mt-2 font-display text-3xl sm:text-4xl">{t.home.welcomeProject}</h3>
                  <div className="mt-7 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
                    {welcomeProjects.map((project) => (
                      <HomeProjectCard key={project.id} project={project} />
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <EmptyState>
              {t.home.projectsPlaceholder}
            </EmptyState>
          )}
        </div>
      </section>

      <GraphicExercises />

      <section id="parcours" className="scroll-mt-24">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 md:py-28">
          <SectionHeading
            index="06"
            eyebrow={t.home.journeyEyebrow}
            title={t.home.journeyTitle}
            action={
              <Link
                to="/parcours"
                className="hidden items-center gap-2 text-sm font-semibold text-accent hover:underline sm:inline-flex"
              >
                {t.home.fullJourney} <ArrowUpRight className="h-4 w-4" />
              </Link>
            }
          />
          {journey.length > 0 ? (
            <ol className="divide-y divide-border">
              {journey.map((item, index) => (
                <li
                  key={item.id}
                  className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-4 py-5 sm:grid-cols-[3.5rem_minmax(0,1fr)_auto] sm:items-center"
                >
                  <span className="font-display text-xl text-accent">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold">{item.title}</p>
                    {item.meta && <p className="mt-1 text-sm text-muted-foreground">{item.meta}</p>}
                  </div>
                  <span className="col-start-2 text-xs uppercase tracking-wider text-muted-foreground sm:col-auto">
                    {item.kind}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState>
              {t.home.journeyPlaceholder}
            </EmptyState>
          )}
        </div>
      </section>

      <section id="contact" className="scroll-mt-24 border-t border-border/70 bg-card/45">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 md:py-28">
          <SectionHeading index="07" eyebrow={t.home.contactEyebrow} title={t.home.contactTitle} />
          <div className="grid gap-12 md:grid-cols-[0.75fr_1.25fr] md:gap-20">
            <aside>
              <p className="max-w-sm text-lg leading-relaxed text-muted-foreground">
                {t.home.contactDescription}
              </p>
              {profile.email && (
                <a
                  href={`mailto:${profile.email}`}
                  onClick={() => trackAnalyticsClick("email")}
                  className="mt-6 inline-block font-medium transition-colors hover:text-accent"
                >
                  {profile.email}
                </a>
              )}
              {socials.length > 0 && (
                <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-3 text-sm">
                  {socials.map((social) => (
                    <li key={social.id}>
                      <a
                        href={social.url}
                        onClick={() => {
                          if (getSocialPlatform(social.url) === "linkedin") {
                            trackAnalyticsClick("linkedin");
                          }
                        }}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-accent"
                      >
                        {localizedText(social.label, social.label_en, language)}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              {socials.length === 0 && (
                <p className="mt-8 text-sm text-muted-foreground">{t.home.socialsPlaceholder}</p>
              )}
            </aside>
            <ContactForm />
          </div>
        </div>
      </section>
    </>
  );
}

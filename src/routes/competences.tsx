import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { skillsQuery } from "@/lib/queries";
import { PageIntro, SectionHeading, pageHead } from "@/components/site/ui";
import { getPortfolioSkillGroups } from "@/lib/skills";
import { getPortfolioTools } from "@/lib/tools";
import { ToolsGrid } from "@/components/site/ToolsGrid";
import { localizeSkill, useI18n, useLocalizedMeta } from "@/lib/i18n";

export const Route = createFileRoute("/competences")({
  head: () => pageHead("Compétences et outils", "Compétences en stratégie digitale, création visuelle, audiovisuel, gestion de projets et développement web, et outils numériques utilisés."),
  loader: ({ context }) => context.queryClient.ensureQueryData(skillsQuery),
  component: Skills,
});

function Skills() {
  const { language, t } = useI18n();
  const { data } = useSuspenseQuery(skillsQuery);
  useLocalizedMeta(t.skills.metaTitle, t.skills.metaDescription);
  const translatedSkills = data.map((skill) => localizeSkill(skill, language));
  const groups = getPortfolioSkillGroups(translatedSkills);
  const tools = getPortfolioTools(translatedSkills);
  return (
    <>
      <PageIntro eyebrow={t.skills.eyebrow} title={<>{t.skills.title}</>}>
        <p>{t.skills.description}</p>
      </PageIntro>
      <section className="mx-auto max-w-6xl space-y-14 px-5 pb-16 sm:px-8 sm:space-y-16">
        {groups.map(({ category, skills }, index) => (
          <section key={category} className="grid gap-6 border-t border-border pt-7 sm:gap-8 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
            <div className="md:sticky md:top-28 md:self-start">
              <p className="font-display text-5xl text-accent">{String(index + 1).padStart(2, "0")}</p>
              <h2 className="mt-2 font-display text-2xl font-medium leading-tight sm:text-3xl">{category}</h2>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {skills.map((skill) => (
                <li key={skill.id} className="border-b border-border/80 py-4 transition-colors hover:border-accent/60">
                  <p className="text-sm font-medium leading-relaxed sm:text-base">{skill.name}</p>
                  {skill.description && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{skill.description}</p>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </section>
      <section id="outils" className="scroll-mt-24 border-t border-border/70 bg-card/45">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 md:py-20">
          <SectionHeading
            index={String(groups.length + 1).padStart(2, "0")}
            eyebrow={t.skills.toolsEyebrow}
            title={t.skills.toolsTitle}
          />
          <p className="mb-9 max-w-3xl text-base leading-7 text-muted-foreground sm:text-lg">
            {t.skills.toolsDescription}
          </p>
          <ToolsGrid tools={tools} />
        </div>
      </section>
    </>
  );
}

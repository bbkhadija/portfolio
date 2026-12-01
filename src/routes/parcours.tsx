import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Award } from "lucide-react";
import { certificationsQuery, educationsQuery, experiencesQuery, groupBy } from "@/lib/queries";
import { PageIntro, pageHead } from "@/components/site/ui";
import { experienceKindLabel, localizedText, useI18n, useLocalizedMeta } from "@/lib/i18n";

export const Route = createFileRoute("/parcours")({
  head: () => pageHead("Parcours", "De l'informatique au digital : mes formations et certifications."),
  loader: ({ context: { queryClient: q } }) => Promise.all([q.ensureQueryData(educationsQuery), q.ensureQueryData(certificationsQuery), q.ensureQueryData(experiencesQuery)]),
  component: Journey,
});

type Item = { id: string; title: string; meta: string; description: string | null };

function Timeline({ title, items }: { title: string; items: Item[] }) {
  if (items.length === 0) return null;
  return (
    <section className="grid gap-8 border-t border-border pt-10 md:grid-cols-[1fr_2.2fr]">
      <h2 className="font-display text-3xl">{title}</h2>
      <ol className="relative space-y-10 border-l border-border pl-8">
        {items.map((i) => (
          <li key={i.id} className="relative">
            <span className="absolute -left-[37px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-background bg-accent" />
            <p className="text-lg font-semibold">{i.title}</p>
            {i.meta && <p className="mt-1 text-sm text-muted-foreground">{i.meta}</p>}
            {i.description && <p className="mt-3 whitespace-pre-line leading-relaxed text-muted-foreground">{i.description}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

function CertificationGrid({ items }: { items: Item[] }) {
  if (items.length === 0) return null;

  return (
    <section className="grid gap-8 border-t border-border pt-10 md:grid-cols-[1fr_2.2fr]">
      <h2 className="font-display text-3xl">Certifications</h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <li key={item.id} className="rounded-xl border border-border bg-card/45 p-5 transition-colors duration-300 hover:border-accent/50 sm:p-6">
            <Award className="h-5 w-5 text-accent" aria-hidden="true" />
            <h3 className="mt-5 font-display text-2xl font-medium leading-snug">{item.title}</h3>
            {item.meta && <p className="mt-2 text-sm text-muted-foreground">{item.meta}</p>}
            {item.description && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{item.description}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Journey() {
  const { language, t } = useI18n();
  const { data: edu } = useSuspenseQuery(educationsQuery);
  const { data: certs } = useSuspenseQuery(certificationsQuery);
  const { data: exps } = useSuspenseQuery(experiencesQuery);
  const byKind = groupBy(exps, (e) => e.kind);
  useLocalizedMeta(t.journey.metaTitle, t.journey.metaDescription);
  const join = (...v: (string | null)[]) => v.filter(Boolean).join(" · ");
  return (
    <>
      <PageIntro eyebrow={t.journey.eyebrow} title={<>{t.journey.title}</>}>
        <p>{t.journey.intro}</p>
      </PageIntro>
      <div className="mx-auto max-w-6xl space-y-16 px-5 sm:px-8">
        <Timeline title={t.journey.education} items={edu.map((e) => ({ id: e.id, title: localizedText(e.title, e.title_en, language), meta: join(localizedText(e.institution, e.institution_en, language), localizedText(e.period, e.period_en, language)), description: localizedText(e.description, e.description_en, language) }))} />
        <CertificationGrid items={certs.map((c) => ({ id: c.id, title: localizedText(c.title, c.title_en, language), meta: join(localizedText(c.issuer, c.issuer_en, language), localizedText(c.date_label, c.date_label_en, language)), description: localizedText(c.description, c.description_en, language) }))} />
        {(["experience", "stage", "freelance", "academique", "responsabilite"] as const).map((k) => (
          <Timeline key={k} title={experienceKindLabel(k, language)} items={(byKind.get(k) ?? []).map((e) => ({ id: e.id, title: localizedText(e.title, e.title_en, language), meta: join(localizedText(e.organization, e.organization_en, language), localizedText(e.period, e.period_en, language)), description: localizedText(e.description, e.description_en, language) }))} />
        ))}
      </div>
    </>
  );
}

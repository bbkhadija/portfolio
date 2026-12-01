import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { profileQuery } from "@/lib/queries";
import { Monogram, PageIntro, Paragraphs, pageHead } from "@/components/site/ui";
import { useI18n, useLocalizedMeta, localizedText } from "@/lib/i18n";

export const Route = createFileRoute("/a-propos")({
  head: () => pageHead("À propos", "Mon parcours, ma vision du digital, mes valeurs et mes objectifs."),
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery),
  component: About,
});

function About() {
  const { language, t } = useI18n();
  const { data: p } = useSuspenseQuery(profileQuery);
  useLocalizedMeta(t.about.metaTitle, t.about.metaDescription);
  const [failedPhotos, setFailedPhotos] = useState<string[]>([]);
  const photoSources = [
    p.about_photo_url?.trim(),
    p.photo_url?.trim(),
    "/images/Img_khadija.png",
  ].filter((source, index, sources): source is string => Boolean(source) && sources.indexOf(source) === index);
  const photoSource = photoSources.find((source) => !failedPhotos.includes(source));
  const blocks = [
    {
      t: t.about.journeyTitle,
      v: localizedText(p.about_journey, p.about_journey_en, language) || t.about.journeyFallback,
    },
    {
      t: t.about.visionTitle,
      v: localizedText(p.about_vision, p.about_vision_en, language) || t.about.visionFallback,
    },
    {
      t: t.about.motivationTitle,
      v: localizedText(p.about_motivation, p.about_motivation_en, language) || t.about.motivationFallback,
    },
    {
      t: t.about.valuesTitle,
      v: localizedText(p.about_values, p.about_values_en, language) || t.about.valuesFallback,
    },
    {
      t: t.about.goalsTitle,
      v: localizedText(p.about_goals, p.about_goals_en, language) || t.about.goalsFallback,
    },
  ];

  return (
    <>
      <PageIntro eyebrow={t.about.eyebrow} title={<>{t.home.heroPrefix} <span className="italic text-accent">{p.full_name}</span>.</>}>
        <Paragraphs
          text={localizedText(p.about_intro, p.about_intro_en, language).trim() || t.about.introFallback}
        />
      </PageIntro>
      <section className="mx-auto grid max-w-6xl gap-12 px-5 pb-16 sm:px-8 md:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] md:gap-16 lg:gap-24">
        <figure className="relative mx-auto w-full max-w-[420px] md:sticky md:top-28 md:mb-auto">
          <div className="absolute -bottom-3 -right-3 h-3/4 w-3/4 rounded-br-[4rem] bg-secondary" aria-hidden />
          {photoSource ? (
            <img
              src={photoSource}
              alt={`${t.about.portraitPrefix} ${p.full_name}`}
              loading="lazy"
              onError={() => setFailedPhotos((failed) => [...failed, photoSource])}
              className="relative aspect-[4/5] w-full rounded-xl border border-border/70 object-cover shadow-card"
            />
          ) : (
            <Monogram name={p.full_name} className="relative aspect-[4/5] w-full rounded-xl" />
          )}
        </figure>

        <div className="space-y-12">
          {blocks.map((block, index) => (
            <article key={block.t} className="border-t border-border pt-6 sm:pt-7">
              <p className="eyebrow">{String(index + 1).padStart(2, "0")}</p>
              <h2 className="mt-2 font-display text-3xl leading-tight sm:text-4xl">{block.t}</h2>
              <Paragraphs text={block.v} className="mt-4 text-base leading-8 text-muted-foreground sm:text-lg" />
            </article>
          ))}
          <Link to="/contact" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground">
            {t.about.contact} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </>
  );
}

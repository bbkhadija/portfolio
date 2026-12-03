import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Award, Download, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import { certificationsQuery, educationsQuery, experiencesQuery, groupBy } from "@/lib/queries";
import { PageIntro, pageHead } from "@/components/site/ui";
import { experienceKindLabel, localizedText, useI18n, useLocalizedMeta } from "@/lib/i18n";
import { requestPublicCertificationDocumentUrl } from "@/lib/certification-documents";

export const Route = createFileRoute("/parcours")({
  head: () =>
    pageHead("Parcours", "De l'informatique au digital : mes formations et certifications."),
  loader: ({ context: { queryClient: q } }) =>
    Promise.all([
      q.ensureQueryData(educationsQuery),
      q.ensureQueryData(certificationsQuery),
      q.ensureQueryData(experiencesQuery),
    ]),
  component: Journey,
});

type Item = { id: string; title: string; meta: string; description: string | null };
type CertificationItem = {
  id: string;
  title: string;
  issuer: string | null;
  date: string | null;
  description: string | null;
  verificationUrl: string | null;
  hasDocument: boolean;
};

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
            {i.description && (
              <p className="mt-3 whitespace-pre-line leading-relaxed text-muted-foreground">
                {i.description}
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function safeVerificationUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function CertificationGrid({
  items,
  language,
}: {
  items: CertificationItem[];
  language: "fr" | "en";
}) {
  const [busyDocument, setBusyDocument] = useState<string | null>(null);
  if (items.length === 0) return null;

  async function openDocument(item: CertificationItem, download: boolean) {
    if (!item.hasDocument || busyDocument) return;
    const tab = window.open("about:blank", "_blank");
    if (!tab) {
      toast.error(
        language === "en"
          ? "Allow pop-ups to open the certificate."
          : "Autorisez les fenêtres contextuelles pour ouvrir l’attestation.",
      );
      return;
    }
    tab.opener = null;
    setBusyDocument(item.id);
    try {
      const { url } = await requestPublicCertificationDocumentUrl(item.id, download);
      tab.location.replace(url);
    } catch {
      tab.close();
      toast.error(
        language === "en"
          ? "The certificate is temporarily unavailable."
          : "L’attestation est momentanément indisponible.",
      );
    } finally {
      setBusyDocument(null);
    }
  }

  return (
    <section className="grid gap-8 border-t border-border pt-10 md:grid-cols-[1fr_2.2fr]">
      <h2 className="font-display text-3xl">Certifications</h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <li
            key={item.id}
            className="rounded-xl border border-border bg-card/45 p-5 transition-colors duration-300 hover:border-accent/50 sm:p-6"
          >
            <Award className="h-5 w-5 text-accent" aria-hidden="true" />
            <h3 className="mt-5 font-display text-2xl font-medium leading-snug">{item.title}</h3>
            {(item.issuer || item.date) && (
              <p className="mt-2 text-sm text-muted-foreground">
                {[item.issuer, item.date].filter(Boolean).join(" · ")}
              </p>
            )}
            {item.description && (
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                {item.description}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-3 text-sm">
              {safeVerificationUrl(item.verificationUrl) && (
                <a
                  href={safeVerificationUrl(item.verificationUrl) ?? undefined}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-accent hover:underline"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  {language === "en" ? "Verify" : "Vérifier"}
                </a>
              )}
              {item.hasDocument && (
                <>
                  <button
                    type="button"
                    disabled={busyDocument !== null}
                    onClick={() => void openDocument(item, false)}
                    className="inline-flex items-center gap-1 text-accent hover:underline disabled:opacity-60"
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    {language === "en" ? "View certificate" : "Consulter l’attestation"}
                  </button>
                  <button
                    type="button"
                    disabled={busyDocument !== null}
                    onClick={() => void openDocument(item, true)}
                    className="inline-flex items-center gap-1 text-accent hover:underline disabled:opacity-60"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {language === "en" ? "Download" : "Télécharger"}
                  </button>
                </>
              )}
            </div>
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
        <Timeline
          title={t.journey.education}
          items={edu.map((e) => ({
            id: e.id,
            title: localizedText(e.title, e.title_en, language),
            meta: join(
              localizedText(e.institution, e.institution_en, language),
              localizedText(e.period, e.period_en, language),
            ),
            description: localizedText(e.description, e.description_en, language),
          }))}
        />
        <CertificationGrid
          language={language}
          items={certs.map((c) => ({
            id: c.id,
            title: localizedText(c.title, c.title_en, language),
            issuer: localizedText(c.issuer, c.issuer_en, language),
            date: localizedText(c.date_label, c.date_label_en, language),
            description: localizedText(c.description, c.description_en, language),
            verificationUrl: c.url,
            hasDocument: Boolean(c.document_path),
          }))}
        />
        {(["experience", "stage", "freelance", "academique", "responsabilite"] as const).map(
          (k) => (
            <Timeline
              key={k}
              title={experienceKindLabel(k, language)}
              items={(byKind.get(k) ?? []).map((e) => ({
                id: e.id,
                title: localizedText(e.title, e.title_en, language),
                meta: join(
                  localizedText(e.organization, e.organization_en, language),
                  localizedText(e.period, e.period_en, language),
                ),
                description: localizedText(e.description, e.description_en, language),
              }))}
            />
          ),
        )}
      </div>
    </>
  );
}

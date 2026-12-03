import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Download, Eye } from "lucide-react";
import { profileQuery } from "@/lib/queries";
import { PageIntro, pageHead } from "@/components/site/ui";
import { requestCvSignedUrl } from "@/lib/cv";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useI18n, useLocalizedMeta } from "@/lib/i18n";
import { trackAnalyticsClick } from "@/lib/analytics";

export const Route = createFileRoute("/cv")({
  head: () =>
    pageHead("CV", "Consultez et téléchargez le CV de Kadidiatou Souaré, Référente Digitale."),
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery),
  component: Cv,
});

function Cv() {
  const { language, t } = useI18n();
  const { data: p } = useSuspenseQuery(profileQuery);
  useLocalizedMeta(t.cv.metaTitle, t.cv.metaDescription);
  const signedUrlQuery = useQuery({
    queryKey: ["public-cv-signed-url", language],
    queryFn: () => requestCvSignedUrl(language),
    enabled: p.cv_visible && isSupabaseConfigured,
    staleTime: 4 * 60 * 1000,
    refetchInterval: p.cv_visible && isSupabaseConfigured ? 4 * 60 * 1000 : false,
  });
  const cv = p.cv_visible ? (signedUrlQuery.data?.url ?? null) : null;
  const downloadName =
    language === "fr" ? "CV-Kadidiatou-Souare.pdf" : "CV-Kadidiatou-Souare-EN.pdf";
  const [isCvVisible, setIsCvVisible] = useState(false);
  return (
    <>
      <PageIntro
        eyebrow={t.cv.eyebrow}
        title={
          <>
            {t.cv.possessiveTitle} <span className="italic text-accent">CV</span>
          </>
        }
      >
        <p>
          {t.cv.description}
        </p>
      </PageIntro>
      <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        <div className="mb-7 flex flex-col gap-5 border-y border-border py-6 sm:flex-row sm:items-center sm:justify-between">
          {cv ? (
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                aria-expanded={isCvVisible}
                aria-controls="cv-preview"
                onClick={() => {
                  if (!isCvVisible) trackAnalyticsClick("cv");
                  setIsCvVisible((visible) => !visible);
                }}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-foreground/25 px-6 py-3 text-sm font-semibold transition-colors hover:border-accent hover:text-accent"
              >
                <Eye className="h-4 w-4" /> {isCvVisible ? t.cv.hide : t.cv.show}
              </button>
              <a
                href={`${cv}${cv.includes("?") ? "&" : "?"}download=${downloadName}`}
                onClick={() => trackAnalyticsClick("cv")}
                download={downloadName}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                <Download className="h-4 w-4" /> {t.cv.download}
              </a>
            </div>
          ) : p.cv_visible && isSupabaseConfigured && signedUrlQuery.isPending ? (
            <p className="text-sm text-muted-foreground">{t.cv.loading}</p>
          ) : p.cv_visible && isSupabaseConfigured && signedUrlQuery.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {t.cv.error}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t.cv.unavailable}
            </p>
          )}
          <Link
            to="/contact"
            className="text-sm font-semibold text-accent underline decoration-accent/40 underline-offset-4 transition-colors hover:text-foreground"
          >
            {t.cv.contact}
          </Link>
        </div>
        {cv && isCvVisible && (
          <div id="cv-preview" className="overflow-hidden rounded-lg border border-border bg-card">
            <iframe
              src={cv}
              title={t.cv.previewTitle}
              className="h-[70vh] min-h-[28rem] w-full sm:h-[80vh]"
            />
          </div>
        )}
      </section>
    </>
  );
}

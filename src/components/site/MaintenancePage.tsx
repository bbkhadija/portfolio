import type { Language } from "@/lib/i18n";

const COPY = {
  fr: {
    eyebrow: "Portfolio",
    title: "Maintenance en cours",
  },
  en: {
    eyebrow: "Portfolio",
    title: "Under maintenance",
  },
} satisfies Record<Language, { eyebrow: string; title: string }>;

export function MaintenancePage({ language, message }: { language: Language; message: string }) {
  const copy = COPY[language];

  return (
    <section
      aria-labelledby="maintenance-title"
      className="grid min-h-[65vh] place-items-center bg-background px-5 py-16"
    >
      <div className="max-w-xl text-center">
        <p className="eyebrow">{copy.eyebrow}</p>
        <h1 id="maintenance-title" className="mt-4 font-display text-4xl font-medium sm:text-5xl">
          {copy.title}
        </h1>
        <p className="mt-5 text-base leading-7 text-muted-foreground">{message}</p>
      </div>
    </section>
  );
}

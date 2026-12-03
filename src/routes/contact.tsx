import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Linkedin, Mail, Phone } from "lucide-react";
import { ContactForm } from "@/components/site/ContactForm";
import { pageHead } from "@/components/site/ui";
import { contactPhoneQuery, profileQuery, settingsQuery, socialQuery } from "@/lib/queries";
import { getLinkedInLink } from "@/lib/social";
import { useI18n, useLocalizedMeta, localizedText } from "@/lib/i18n";
import { trackAnalyticsClick } from "@/lib/analytics";

export const Route = createFileRoute("/contact")({
  head: () =>
    pageHead("Contact", "Une opportunité, un projet ou une idée à partager ? Écrivez-moi."),
  component: Contact,
});

function Contact() {
  const { language, t } = useI18n();
  const { data: profile } = useSuspenseQuery(profileQuery);
  const { data: settings } = useSuspenseQuery(settingsQuery);
  const { data: socialLinks } = useSuspenseQuery(socialQuery);
  const linkedin = getLinkedInLink(socialLinks);
  const { data: phone, error: phoneError } = useQuery({
    ...contactPhoneQuery,
    enabled: settings.show_phone,
  });
  useLocalizedMeta(t.contact.metaTitle, t.contact.metaDescription);

  return (
    <section className="mx-auto grid max-w-6xl gap-12 px-5 py-16 sm:px-8 sm:py-20 md:grid-cols-[0.85fr_1.15fr] md:gap-20 md:py-24">
      <div>
        <p className="eyebrow">
          <span className="text-muted-foreground">06 — </span>
          {t.contact.eyebrow}
        </p>
        <h1 className="mt-4 font-display text-5xl leading-[1.02] tracking-tight sm:text-7xl">
          {t.contact.titleLead} <span className="italic text-accent">{t.contact.titleAccent}</span>
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
          {localizedText(settings.contact_intro, settings.contact_intro_en, language) ||
            t.contact.description}
        </p>

        <div className="mt-9 space-y-5">
          {profile.email && (
            <div className="flex items-start gap-4">
              <span className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border text-accent">
                <Mail className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="eyebrow">{t.contact.email}</p>
                <a
                  href={`mailto:${profile.email}`}
                  onClick={() => trackAnalyticsClick("email")}
                  className="mt-1 inline-block break-all text-base font-medium transition-colors hover:text-accent sm:text-lg"
                >
                  {profile.email}
                </a>
              </div>
            </div>
          )}
          {settings.show_phone && phone && (
            <div className="flex items-start gap-4">
              <span className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border text-accent">
                <Phone className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="eyebrow">{t.contact.phone}</p>
                <a
                  href={`tel:${phone.replace(/[^\d+]/g, "")}`}
                  className="mt-1 inline-block break-all text-base font-medium transition-colors hover:text-accent sm:text-lg"
                >
                  {phone}
                </a>
              </div>
            </div>
          )}
          {settings.show_phone && phoneError && (
            <p className="text-sm text-destructive" role="status">
              {t.contact.phoneUnavailable}
            </p>
          )}
        </div>

        {linkedin && (
          <div className="mt-9 border-t border-border pt-7">
            <p className="eyebrow">{t.contact.professionalNetwork}</p>
            <h2 className="mt-3 font-display text-3xl leading-snug sm:text-4xl">
              {t.contact.linkedinHeading}
            </h2>
            <a
              href={linkedin.url}
              onClick={() => trackAnalyticsClick("linkedin")}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t.contact.linkedinAria}
              className="mt-4 inline-flex min-h-12 items-center gap-3 rounded-full border border-border py-2 pl-2 pr-5 text-sm font-semibold transition-colors hover:border-accent hover:text-accent"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#0A66C2]">
                <Linkedin className="h-6 w-6 text-white" aria-hidden="true" />
              </span>
              {localizedText(linkedin.label, linkedin.label_en, language)}
            </a>
          </div>
        )}
      </div>

      <div className="md:pt-1">
        <ContactForm nameLabel={t.contact.fullName} />
      </div>
    </section>
  );
}

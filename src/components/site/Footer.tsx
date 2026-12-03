import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ExternalLink,
  Facebook,
  Instagram,
  Linkedin,
  Music2,
  Phone,
} from "lucide-react";
import { contactPhoneQuery, profileQuery, settingsQuery, socialQuery } from "@/lib/queries";
import { getLinkedInLink, getSocialPlatform, isLinkedInLabel } from "@/lib/social";
import { useI18n, localizedText } from "@/lib/i18n";
import { PortfolioLogo } from "@/components/site/PortfolioLogo";
import { trackAnalyticsClick } from "@/lib/analytics";

export function Footer() {
  const { language, t } = useI18n();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const hash = useRouterState({ select: (state) => state.location.hash });
  const isHomeSectionActive = (section: string) =>
    pathname === "/" && (hash ? hash === `#${section}` : section === "accueil");
  const { data: profile } = useQuery(profileQuery);
  const { data: settings } = useQuery(settingsQuery);
  const { data: links = [] } = useQuery(socialQuery);
  const linkedin = getLinkedInLink(links);
  const showPhone = settings?.show_phone === true;
  const { data: phone, error: phoneError } = useQuery({ ...contactPhoneQuery, enabled: showPhone });
  return (
    <footer className="mt-24 border-t border-border bg-background">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:px-8 sm:py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Link to="/" className="inline-flex items-center gap-3" aria-label={t.footer.backHome}>
            <PortfolioLogo
              alt={t.header.logoAlt}
              className="h-12 w-[3.75rem] object-contain"
            />
            <span className="font-display text-2xl sm:text-3xl">
              {profile?.full_name ?? "Kadidiatou Souaré"}
            </span>
          </Link>
          <p className="mt-2 text-sm text-muted-foreground">
            {profile
              ? localizedText(profile.job_title, profile.job_title_en, language)
              : t.home.defaultJobTitle}
          </p>
        </div>
        <div className="text-sm">
          <p className="eyebrow mb-3">{t.footer.navigation}</p>
          <ul className="space-y-2 text-muted-foreground">
            <li>
              <a
                href="/#accueil"
                aria-current={isHomeSectionActive("accueil") ? "page" : undefined}
                className="site-nav-link hover:text-foreground"
              >
                {t.footer.home}
              </a>
            </li>
            <li>
              <a
                href="/#apropos"
                aria-current={
                  pathname === "/a-propos" || isHomeSectionActive("apropos") ? "page" : undefined
                }
                className="site-nav-link hover:text-foreground"
              >
                {t.footer.about}
              </a>
            </li>
            <li>
              <a
                href="/#competences"
                aria-current={
                  pathname === "/competences" || isHomeSectionActive("competences")
                    ? "page"
                    : undefined
                }
                className="site-nav-link hover:text-foreground"
              >
                {t.footer.skills}
              </a>
            </li>
            <li>
              <Link
                to="/projets"
                aria-current={pathname.startsWith("/projets") ? "page" : undefined}
                className="site-nav-link hover:text-foreground"
              >
                {t.footer.projects}
              </Link>
            </li>
            <li>
              <Link
                to="/parcours"
                aria-current={pathname === "/parcours" ? "page" : undefined}
                className="site-nav-link hover:text-foreground"
              >
                {t.footer.journey}
              </Link>
            </li>
            <li>
              <Link
                to="/cv"
                onClick={() => trackAnalyticsClick("cv")}
                aria-current={pathname === "/cv" ? "page" : undefined}
                className="site-nav-link hover:text-foreground"
              >
                {t.footer.cv}
              </Link>
            </li>
            <li>
              <Link
                to="/contact"
                aria-current={pathname === "/contact" ? "page" : undefined}
                className="site-nav-link hover:text-foreground"
              >
                {t.footer.contact}
              </Link>
            </li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="eyebrow mb-3">{t.footer.findMe}</p>
          <ul className="space-y-2 text-muted-foreground">
            {profile?.email && (
              <li>
                <a
                  href={`mailto:${profile.email}`}
                  onClick={() => trackAnalyticsClick("email")}
                  className="hover:text-foreground"
                >
                  {profile.email}
                </a>
              </li>
            )}
            {showPhone && phone && (
              <li>
                <a
                  href={`tel:${phone.replace(/[^\d+]/g, "")}`}
                  className="inline-flex items-center gap-2 hover:text-foreground"
                >
                  <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{phone}</span>
                </a>
              </li>
            )}
            {showPhone && phoneError && (
              <li className="text-sm text-destructive" role="status">
                {t.footer.phoneUnavailable}
              </li>
            )}
            {linkedin && (
              <li>
                <a
                  href={linkedin.url}
                  onClick={() => {
                    if (getSocialPlatform(linkedin.url) === "linkedin") {
                      trackAnalyticsClick("linkedin");
                    }
                  }}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t.footer.linkedin}
                  className="inline-flex items-center gap-2 hover:text-foreground"
                >
                  <Linkedin className="h-4 w-4 shrink-0 text-[#0A66C2]" aria-hidden="true" />
                  <span>{linkedin.label}</span>
                </a>
              </li>
            )}
            {links
              .filter((link) => !isLinkedInLabel(link.label))
              .map((l) => (
                <li key={l.id}>
                  <a
                    href={l.url}
                    onClick={() => {
                      if (getSocialPlatform(l.url) === "linkedin") {
                        trackAnalyticsClick("linkedin");
                      }
                    }}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 hover:text-foreground"
                  >
                    <SocialNetworkIcon url={l.url} />
                    {localizedText(l.label, l.label_en, language)}
                  </a>
                </li>
              ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-border/60">
        <p className="mx-auto max-w-6xl px-5 py-5 text-xs text-muted-foreground sm:px-8">
          © {new Date().getFullYear()} {profile?.full_name ?? "Kadidiatou Souaré"}. {t.footer.rights}
        </p>
      </div>
    </footer>
  );
}

function SocialNetworkIcon({ url }: { url: string }) {
  const className = "h-4 w-4 shrink-0";
  switch (getSocialPlatform(url)) {
    case "instagram":
      return <Instagram className={`${className} text-[#E4405F]`} aria-hidden="true" />;
    case "facebook":
      return <Facebook className={`${className} text-[#1877F2]`} aria-hidden="true" />;
    case "tiktok":
      return <Music2 className={className} aria-hidden="true" />;
    case "linkedin":
      return <Linkedin className={`${className} text-[#0A66C2]`} aria-hidden="true" />;
    default:
      return <ExternalLink className={className} aria-hidden="true" />;
  }
}

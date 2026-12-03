import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Menu, Moon, Sun, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { settingsQuery } from "@/lib/queries";
import { useI18n } from "@/lib/i18n";
import { PortfolioLogo } from "@/components/site/PortfolioLogo";
import { useTheme } from "@/lib/theme";
import { trackAnalyticsClick } from "@/lib/analytics";

const NAV = [
  { href: "/#accueil", key: "home" },
  { href: "/#apropos", key: "about" },
  { href: "/#competences", key: "skills" },
  { href: "/#projets", key: "projects" },
  { href: "/#parcours", key: "journey" },
  { href: "/contact", key: "contact" },
] as const;

export function Header() {
  const [open, setOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const { language, setLanguage, t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const { data: settings } = useQuery(settingsQuery);
  const showCv = settings?.show_cv_button ?? true;
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const hash = useRouterState({ select: (state) => state.location.hash });
  const sectionHref = `/#${hash.replace(/^#/, "")}`;
  const activeKey =
    pathname === "/"
      ? (NAV.find((item) => item.href === sectionHref)?.key ?? "home")
      : pathname === "/a-propos"
        ? "about"
        : pathname === "/competences"
          ? "skills"
          : pathname === "/projets" || pathname.startsWith("/projets/")
            ? "projects"
            : pathname === "/parcours"
              ? "journey"
              : pathname === "/contact"
                ? "contact"
                : null;

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-[4.5rem] max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link
          to="/"
          className="flex min-w-0 items-center gap-3"
          onClick={() => setOpen(false)}
          aria-label={t.header.home}
        >
          <PortfolioLogo
            alt={t.header.logoAlt}
            className="h-11 w-[3.25rem] shrink-0 object-contain"
          />
        </Link>

        <nav
          aria-label={t.header.mainNavigation}
          className="hidden items-center gap-0.5 lg:flex xl:gap-1"
        >
          {NAV.map((n) => (
            <a
              key={n.href}
              href={n.href}
              aria-current={n.key === activeKey ? "page" : undefined}
              className="site-nav-link rounded-full px-3 py-2 text-xs font-medium text-muted-foreground transition-colors duration-200 hover:bg-secondary/70 hover:text-foreground xl:px-3.5 xl:text-[13px]"
            >
              {t.header[n.key]}
            </a>
          ))}
          {showCv && (
            <Link
              to="/cv"
              onClick={() => trackAnalyticsClick("cv")}
              aria-current={pathname === "/cv" ? "page" : undefined}
              className="ml-2 whitespace-nowrap rounded-full bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition-all duration-200 hover:bg-accent hover:text-accent-foreground xl:ml-3 xl:px-5 xl:text-[13px]"
            >
              {t.header.downloadCv}
            </Link>
          )}
          <LanguageButtons language={language} setLanguage={setLanguage} labels={t.header} />
          <ThemeButton theme={theme} toggleTheme={toggleTheme} labels={t.header} />
        </nav>

        <button
          ref={menuButtonRef}
          type="button"
          className="grid h-10 w-10 place-items-center rounded-full border border-border lg:hidden"
          aria-label={open ? t.header.closeMenu : t.header.openMenu}
          aria-expanded={open}
          aria-controls="mobile-navigation"
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      <div
        id="mobile-navigation"
        aria-hidden={!open}
        inert={!open}
        className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-300 ease-in-out motion-reduce:transition-none lg:hidden ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <nav aria-label={t.header.mobileNavigation} className="min-h-0 overflow-hidden">
          <div className="border-t border-border bg-background px-5 pb-6 pt-2">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                onClick={() => setOpen(false)}
                aria-current={n.key === activeKey ? "page" : undefined}
                className="site-nav-link block border-b border-border/60 py-3.5 font-display text-2xl transition-colors duration-200 hover:text-accent"
              >
                {t.header[n.key]}
              </a>
            ))}
            {showCv && (
              <Link
                to="/cv"
                aria-current={pathname === "/cv" ? "page" : undefined}
                onClick={() => {
                  trackAnalyticsClick("cv");
                  setOpen(false);
                }}
                className="mt-5 inline-flex min-h-12 items-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                {t.header.downloadCv}
              </Link>
            )}
            <LanguageButtons
              language={language}
              setLanguage={setLanguage}
              labels={t.header}
              className="mt-5"
            />
            <ThemeButton
              theme={theme}
              toggleTheme={toggleTheme}
              labels={t.header}
              className="mt-5"
            />
          </div>
        </nav>
      </div>
    </header>
  );
}

function LanguageButtons({
  language,
  setLanguage,
  labels,
  className = "",
}: {
  language: "fr" | "en";
  setLanguage: (language: "fr" | "en") => void;
  labels: ReturnType<typeof useI18n>["t"]["header"];
  className?: string;
}) {
  return (
    <div
      className={`inline-flex items-center gap-1 rounded-full border border-border p-1 ${className}`}
      aria-label={labels.language}
    >
      {(["fr", "en"] as const).map((value) => (
        <button
          key={value}
          type="button"
          onClick={() => setLanguage(value)}
          aria-pressed={language === value}
          aria-label={value === "fr" ? labels.chooseFrench : labels.chooseEnglish}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold uppercase transition-colors ${
            language === value
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {value}
        </button>
      ))}
    </div>
  );
}

function ThemeButton({
  theme,
  toggleTheme,
  labels,
  className = "",
}: {
  theme: "light" | "dark";
  toggleTheme: () => void;
  labels: ReturnType<typeof useI18n>["t"]["header"];
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === "dark" ? labels.switchToLight : labels.switchToDark}
      aria-pressed={theme === "dark"}
      className={`inline-grid h-9 w-9 place-items-center rounded-full border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground ${className}`}
    >
      {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { MaintenancePage } from "@/components/site/MaintenancePage";
import { Toaster } from "@/components/ui/sonner";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { LanguageProvider, localizedText, useI18n } from "@/lib/i18n";
import { ThemeProvider } from "@/lib/theme";
import { settingsQuery } from "@/lib/queries";
import { fallbackSettings } from "@/lib/fallback";
import { shouldShowMaintenance } from "@/lib/maintenance";
import { recordPageView } from "@/lib/analytics";

function isAdminArea(pathname: string): boolean {
  return pathname.startsWith("/admin") || pathname === "/reinitialiser-mot-de-passe";
}

function NotFoundComponent() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">{t.common.pageNotFound}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t.common.pageMissing}</p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t.common.returnHome}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  const { t } = useI18n();
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t.common.errorTitle}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">{t.common.errorDescription}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t.common.retry}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            {t.common.returnHome}
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Kadidiatou Souaré — Référente Digitale" },
      {
        name: "description",
        content:
          "Portfolio de Kadidiatou Souaré, Référente Digitale : projets, compétences, parcours et contact.",
      },
      { name: "author", content: "Kadidiatou Souaré" },
      { property: "og:title", content: "Kadidiatou Souaré — Référente Digitale" },
      {
        property: "og:description",
        content:
          "Portfolio de Kadidiatou Souaré, Référente Digitale : projets, compétences, parcours et contact.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon-32x32.png", type: "image/png", sizes: "32x32" },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon", sizes: "32x32" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png", sizes: "180x180" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500;1,600&family=Montserrat:wght@300..700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("portfolio-theme");if(t!=="dark"&&t!=="light"){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}if(t==="dark"){document.documentElement.classList.add("dark")}document.documentElement.style.colorScheme=t}catch(e){}})();`,
          }}
        />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const isAdmin = useRouterState({ select: (s) => isAdminArea(s.location.pathname) });
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <LanguageProvider isAdmin={isAdmin}>
          <RootContent />
        </LanguageProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

function RootContent() {
  const isAdmin = useRouterState({ select: (s) => isAdminArea(s.location.pathname) });
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigationKey = useRouterState({
    select: (s) =>
      s.location.state.__TSR_key ??
      s.location.state.key ??
      `${s.location.state.__TSR_index}:${s.location.href}`,
  });
  const { language } = useI18n();
  const { data: settings, isLoading: isSettingsLoading } = useQuery(settingsQuery);
  const showMaintenance = shouldShowMaintenance(settings?.maintenance_enabled ?? false, pathname);
  const checkingMaintenance = !isAdmin && !settings && isSettingsLoading;
  const maintenanceMessage =
    language === "en"
      ? settings?.maintenance_message_en || fallbackSettings.maintenance_message_en || ""
      : settings?.maintenance_message || fallbackSettings.maintenance_message || "";

  useEffect(() => {
    if (isAdmin || checkingMaintenance || showMaintenance) return;
    void recordPageView(pathname, navigationKey).catch(() => {
      console.error("Page view analytics collection failed.");
    });
  }, [checkingMaintenance, isAdmin, navigationKey, pathname, showMaintenance]);

  useEffect(() => {
    if (!settings) return;
    const siteTitle = localizedText(settings.site_title, settings.site_title_en, language);
    const keywords = localizedText(settings.seo_keywords, settings.seo_keywords_en, language);
    const setMeta = (name: string, content: string) => {
      let tag = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
      if (!tag) {
        tag = document.createElement("meta");
        tag.name = name;
        document.head.appendChild(tag);
      }
      tag.content = content;
    };
    if (siteTitle) {
      setMeta("application-name", siteTitle);
      let siteName = document.head.querySelector<HTMLMetaElement>('meta[property="og:site_name"]');
      if (!siteName) {
        siteName = document.createElement("meta");
        siteName.setAttribute("property", "og:site_name");
        document.head.appendChild(siteName);
      }
      siteName.content = siteTitle;
    }
    if (keywords) setMeta("keywords", keywords);
  }, [settings, language]);

  return (
    <>
      {!isAdmin && !showMaintenance && !checkingMaintenance && <Header />}
      <main id="contenu">
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <div key={pathname} className="page-transition">
          {checkingMaintenance ? (
            <div className="grid min-h-[65vh] place-items-center px-5 text-sm text-muted-foreground">
              {language === "en" ? "Loading…" : "Chargement…"}
            </div>
          ) : showMaintenance ? (
            <MaintenancePage language={language} message={maintenanceMessage} />
          ) : (
            <Outlet />
          )}
        </div>
      </main>
      {!isAdmin && !showMaintenance && !checkingMaintenance && <Footer />}
      <Toaster richColors position="top-center" />
    </>
  );
}

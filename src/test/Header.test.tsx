import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    onClick,
    to,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
    <a href={to} onClick={onClick} {...props}>
      {children}
    </a>
  ),
  useRouterState: ({ select }: { select: (state: unknown) => unknown }) =>
    select({ location: { pathname: "/", hash: "" } }),
}));

vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return {
    ...actual,
    useQuery: () => ({ data: { show_cv_button: true } }),
  };
});

vi.mock("@/lib/i18n", () => ({
  useI18n: () => ({
    language: "fr",
    setLanguage: vi.fn(),
    t: {
      header: {
        home: "Accueil",
        about: "À propos",
        skills: "Compétences",
        projects: "Projets",
        journey: "Parcours",
        contact: "Contact",
        downloadCv: "Télécharger mon CV",
        mainNavigation: "Navigation principale",
        mobileNavigation: "Navigation mobile",
        logoAlt: "Logo",
        openMenu: "Ouvrir le menu",
        closeMenu: "Fermer le menu",
        language: "Langue",
        chooseFrench: "Français",
        chooseEnglish: "Anglais",
        switchToDark: "Activer le mode sombre",
        switchToLight: "Activer le mode clair",
      },
    },
  }),
}));

vi.mock("@/components/site/PortfolioLogo", () => ({
  PortfolioLogo: () => <span aria-hidden="true">Logo</span>,
}));

vi.mock("@/lib/theme", () => ({
  useTheme: () => ({ theme: "light", toggleTheme: vi.fn() }),
}));

vi.mock("@/lib/analytics", () => ({ trackAnalyticsClick: vi.fn() }));

import { Header } from "@/components/site/Header";

describe("responsive Header navigation", () => {
  beforeEach(() => {
    render(<Header />);
  });

  it("preserves desktop navigation and exposes a keyboard-operable mobile menu toggle", () => {
    const desktopNav = screen.getByRole("navigation", {
      name: "Navigation principale",
      hidden: true,
    });
    const toggle = screen.getByRole("button", { name: "Ouvrir le menu" });

    expect(desktopNav).toHaveClass("hidden", "lg:flex");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "mobile-navigation");
  });

  it("opens the mobile menu and closes it with Escape, restoring focus to the toggle", () => {
    const toggle = screen.getByRole("button", { name: "Ouvrir le menu" });
    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAccessibleName("Fermer le menu");
    expect(screen.getByRole("navigation", { name: "Navigation mobile" })).toBeVisible();
    expect(document.getElementById("mobile-navigation")).not.toHaveAttribute("inert");
    expect(document.getElementById("mobile-navigation")).toHaveClass(
      "transition-[grid-template-rows,opacity]",
    );

    fireEvent.keyDown(document, { key: "Escape" });

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
    expect(document.getElementById("mobile-navigation")).toHaveAttribute("inert");
    expect(document.getElementById("mobile-navigation")).toHaveAttribute("aria-hidden", "true");
  });

  it("closes after selecting a mobile navigation link", () => {
    const toggle = screen.getByRole("button", { name: "Ouvrir le menu" });
    fireEvent.click(toggle);
    const contactLink = within(
      screen.getByRole("navigation", { name: "Navigation mobile" }),
    ).getByRole("link", { name: "Contact" });
    contactLink.addEventListener("click", (event) => event.preventDefault(), { once: true });
    fireEvent.click(contactLink);

    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PortfolioLogo } from "@/components/site/PortfolioLogo";
import { ThemeProvider, useTheme } from "@/lib/theme";

vi.mock("@/lib/queries", () => ({
  profileLogoQuery: {
    queryKey: ["profile-logo"],
    queryFn: async () => null,
  },
}));

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button type="button" onClick={toggleTheme}>
      {theme}
    </button>
  );
}

describe("portfolio logo theme variants", () => {
  it("uses the light and preserved-color dark logo variants as the theme changes", async () => {
    document.documentElement.classList.remove("dark");
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ThemeToggle />
          <PortfolioLogo alt="Portfolio logo" className="h-10 w-10" />
        </ThemeProvider>
      </QueryClientProvider>,
    );

    const logos = screen.getAllByRole("img", { name: "Portfolio logo" });
    const lightLogo = logos.find((image) => image.classList.contains("dark:hidden"));
    const darkLogo = logos.find((image) => image.classList.contains("dark:block"));
    expect(lightLogo).toHaveAttribute("src", "/images/Fichier_2.svg");
    expect(darkLogo).toHaveAttribute("src", "/images/Fichier_2-dark.svg");
    expect(lightLogo?.parentElement).toHaveClass("p-1.5", "sm:p-2", "md:p-2.5", "lg:p-3");
    expect(darkLogo?.parentElement).toBe(lightLogo?.parentElement);

    fireEvent.click(screen.getByRole("button", { name: "light" }));

    await waitFor(() => {
      expect(document.documentElement).toHaveClass("dark");
      expect(screen.getByRole("button", { name: "dark" })).toBeInTheDocument();
    });
  });
});

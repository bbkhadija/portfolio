import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { LanguageProvider, localizedText, skillNameLabel, useI18n } from "@/lib/i18n";

function LanguageProbe() {
  const { language, setLanguage } = useI18n();
  return (
    <div>
      <span data-testid="language">{language}</span>
      <button type="button" onClick={() => setLanguage("en")}>
        English
      </button>
    </div>
  );
}

const storage = new Map<string, string>();

beforeEach(() => {
  storage.clear();
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      clear: () => storage.clear(),
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, String(value)),
    },
  });
});

afterEach(() => {
  window.localStorage.clear();
  document.documentElement.lang = "fr";
});

describe("portfolio language", () => {
  it("restores the saved language and updates the document language", async () => {
    window.localStorage.setItem("portfolio-language", "en");
    render(
      <LanguageProvider>
        <LanguageProbe />
      </LanguageProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("language")).toHaveTextContent("en");
      expect(document.documentElement).toHaveAttribute("lang", "en");
    });
  });

  it("persists a language change and falls back to French when translation is missing", async () => {
    render(
      <LanguageProvider>
        <LanguageProbe />
      </LanguageProvider>,
    );
    expect(screen.getByTestId("language")).toHaveTextContent("fr");
    fireEvent.click(screen.getByRole("button", { name: "English" }));

    await waitFor(() => {
      expect(window.localStorage.getItem("portfolio-language")).toBe("en");
      expect(document.documentElement).toHaveAttribute("lang", "en");
    });
    expect(localizedText("Mon projet", null, "en")).toBe("Mon projet");
    expect(skillNameLabel("Stratégie digitale", "en")).toBe("Digital strategy");
  });

  it("keeps the admin document language French without losing the visitor preference", async () => {
    window.localStorage.setItem("portfolio-language", "en");
    render(
      <LanguageProvider isAdmin>
        <LanguageProbe />
      </LanguageProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("language")).toHaveTextContent("fr");
      expect(document.documentElement).toHaveAttribute("lang", "fr");
      expect(window.localStorage.getItem("portfolio-language")).toBe("en");
    });
  });
});

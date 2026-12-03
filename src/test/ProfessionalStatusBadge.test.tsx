import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ProfessionalStatusBadge } from "@/components/site/ProfessionalStatusBadge";
import { LanguageProvider } from "@/lib/i18n";
import { PROFESSIONAL_STATUSES, type ProfessionalStatus } from "@/lib/types";

const frenchLabels: Record<ProfessionalStatus, string> = {
  employed: "En poste",
  internship: "En stage",
  available: "Disponible",
  freelance: "Disponible en freelance",
};

const englishLabels: Record<ProfessionalStatus, string> = {
  employed: "Employed",
  internship: "On an internship",
  available: "Available",
  freelance: "Available for freelance work",
};

const savedValues = new Map<string, string>();

function renderBadge(status: ProfessionalStatus | null, visible = true) {
  return render(
    <LanguageProvider>
      <ProfessionalStatusBadge status={status} visible={visible} />
    </LanguageProvider>,
  );
}

beforeEach(() => {
  savedValues.clear();
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      clear: () => savedValues.clear(),
      getItem: (key: string) => savedValues.get(key) ?? null,
      setItem: (key: string, value: string) => savedValues.set(key, String(value)),
      removeItem: (key: string) => savedValues.delete(key),
    },
  });
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe("ProfessionalStatusBadge", () => {
  it.each(PROFESSIONAL_STATUSES)("shows the French label for %s", (status) => {
    renderBadge(status);
    expect(screen.getByText(frenchLabels[status])).toBeInTheDocument();
  });

  it.each(PROFESSIONAL_STATUSES)("shows the English label for %s", async (status) => {
    window.localStorage.setItem("portfolio-language", "en");
    renderBadge(status);
    expect(await screen.findByText(englishLabels[status])).toBeInTheDocument();
  });

  it("hides the badge when disabled or when no status is selected", () => {
    const { rerender } = renderBadge("available", false);
    expect(screen.queryByText("Disponible")).not.toBeInTheDocument();

    rerender(
      <LanguageProvider>
        <ProfessionalStatusBadge status={null} visible />
      </LanguageProvider>,
    );
    expect(screen.queryByText("Disponible")).not.toBeInTheDocument();
  });
});

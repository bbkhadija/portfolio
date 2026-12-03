import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MaintenancePage } from "@/components/site/MaintenancePage";
import { shouldShowMaintenance } from "@/lib/maintenance";

describe("maintenance mode", () => {
  it("shows maintenance for public routes only when enabled", () => {
    expect(shouldShowMaintenance(true, "/")).toBe(true);
    expect(shouldShowMaintenance(false, "/")).toBe(false);
    expect(shouldShowMaintenance(true, "/projets/example")).toBe(true);
  });

  it("keeps admin and password recovery routes accessible", () => {
    expect(shouldShowMaintenance(true, "/admin")).toBe(false);
    expect(shouldShowMaintenance(true, "/admin/parametres")).toBe(false);
    expect(shouldShowMaintenance(true, "/reinitialiser-mot-de-passe")).toBe(false);
  });

  it("renders the selected language and corresponding maintenance message", () => {
    render(<MaintenancePage language="en" message="We will be back soon." />);

    expect(screen.getByRole("heading", { name: "Under maintenance" })).toBeInTheDocument();
    expect(screen.getByText("We will be back soon.")).toBeInTheDocument();
  });

  it("renders the French maintenance heading and message when French is selected", () => {
    render(<MaintenancePage language="fr" message="Le site revient bientôt." />);

    expect(screen.getByRole("heading", { name: "Maintenance en cours" })).toBeInTheDocument();
    expect(screen.getByText("Le site revient bientôt.")).toBeInTheDocument();
  });
});

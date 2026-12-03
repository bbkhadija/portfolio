import { act, render, screen, waitFor } from "@testing-library/react";
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { routeTree } from "@/routeTree.gen";

const { recordPageView, settingsQueryFn } = vi.hoisted(() => ({
  recordPageView: vi.fn(),
  settingsQueryFn: vi.fn(),
}));

vi.mock("@/lib/analytics", () => ({
  recordPageView,
  recordAnalyticsClick: vi.fn(),
  trackAnalyticsClick: vi.fn(),
}));

vi.mock("@/lib/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/queries")>();
  return {
    ...actual,
    settingsQuery: { queryKey: ["settings"], queryFn: settingsQueryFn },
  };
});

vi.mock("@/components/site/Header", () => ({ Header: () => null }));
vi.mock("@/components/site/Footer", () => ({ Footer: () => null }));
vi.mock("@/components/ui/sonner", () => ({ Toaster: () => null }));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

function settings(maintenanceEnabled: boolean) {
  return {
    maintenance_enabled: maintenanceEnabled,
    maintenance_message: "Maintenance",
    maintenance_message_en: "Maintenance",
    site_title: "",
    site_title_en: "",
    seo_keywords: "",
    seo_keywords_en: "",
  };
}

describe("root analytics page views", () => {
  beforeEach(() => {
    recordPageView.mockReset().mockResolvedValue(true);
    settingsQueryFn.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("waits for maintenance settings and resumes tracking when maintenance is disabled", async () => {
    const pendingSettings = deferred<ReturnType<typeof settings>>();
    settingsQueryFn.mockReturnValue(pendingSettings.promise);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const router = createRouter({
      routeTree,
      context: { queryClient },
      history: createMemoryHistory({ initialEntries: ["/analytics-test-page"] }),
    });
    await router.load();

    render(<RouterProvider router={router} />);
    await screen.findByText("Chargement…");
    expect(recordPageView).not.toHaveBeenCalled();

    await act(async () => {
      pendingSettings.resolve(settings(true));
      await pendingSettings.promise;
    });
    expect(await screen.findByRole("heading", { name: "Maintenance en cours" })).toBeVisible();
    expect(recordPageView).not.toHaveBeenCalled();

    await act(async () => {
      queryClient.setQueryData(["settings"], settings(false));
    });
    await waitFor(() => expect(recordPageView).toHaveBeenCalledOnce());
    expect(recordPageView).toHaveBeenCalledWith("/analytics-test-page", expect.any(String));

    queryClient.clear();
  });
});

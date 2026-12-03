import { beforeEach, describe, expect, it, vi } from "vitest";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock("@/lib/supabase", () => ({
  requireSupabase: () => ({ functions: { invoke } }),
}));

import { trackAnalyticsClick } from "@/lib/analytics";

const visitorId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const storage = {
  getItem: vi.fn(() => visitorId),
  setItem: vi.fn(),
};

describe("analytics click tracking", () => {
  beforeEach(() => {
    invoke.mockReset().mockResolvedValue({ error: null });
    storage.getItem.mockReturnValue(visitorId);
    storage.setItem.mockReset();
    Object.defineProperty(window, "localStorage", { configurable: true, value: storage });
    window.history.replaceState({}, "", "/contact");
  });

  it.each([
    ["cv", undefined],
    ["linkedin", undefined],
    ["email", undefined],
    ["project", "projet-exemple"],
  ] as const)(
    "sends only the %s click target and its permitted identifier",
    async (target, slug) => {
      trackAnalyticsClick(target, slug);

      await vi.waitFor(() => expect(invoke).toHaveBeenCalledOnce());
      const body = invoke.mock.calls[0]?.[1]?.body;
      expect(body).toBeDefined();
      expect(body).toMatchObject({
        event_type: "click",
        visitor_id: visitorId,
        page_path: "/contact",
        click_target: target,
      });
      expect(body).not.toHaveProperty("email");
      expect(body).not.toHaveProperty("url");
      if (target === "project") {
        expect(body.click_target_id).toBe(slug);
      } else {
        expect(body).not.toHaveProperty("click_target_id");
      }
    },
  );

  it.each(["/admin/messages", "/reinitialiser-mot-de-passe"])(
    "does not send clicks from excluded route %s",
    async (path) => {
      window.history.replaceState({}, "", path);

      trackAnalyticsClick("email");
      await Promise.resolve();

      expect(invoke).not.toHaveBeenCalled();
    },
  );

  it("does not let collection failures interrupt a link action", async () => {
    invoke.mockRejectedValue(new Error("private backend detail"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => trackAnalyticsClick("linkedin")).not.toThrow();
    await vi.waitFor(() =>
      expect(consoleError).toHaveBeenCalledWith("Analytics click collection failed."),
    );
    expect(consoleError).not.toHaveBeenCalledWith(
      expect.stringContaining("private backend detail"),
    );

    consoleError.mockRestore();
  });
});

import { describe, expect, it, vi } from "vitest";
import { createAnalyticsClient, type AnalyticsRequest } from "../lib/analytics";

const visitorId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function createStorage(initialValue: string | null = null) {
  let value = initialValue;
  return {
    getItem: vi.fn(() => value),
    setItem: vi.fn((_key: string, nextValue: string) => {
      value = nextValue;
    }),
    value: () => value,
  };
}

function createClient(
  options: {
    storedVisitorId?: string | null;
    invoke?: (event: AnalyticsRequest) => Promise<void>;
  } = {},
) {
  const storage = createStorage(options.storedVisitorId ?? null);
  const invoke = vi.fn(options.invoke ?? (async () => {}));
  const randomUUID = vi.fn(() => visitorId);
  const client = createAnalyticsClient({
    isBrowser: () => true,
    getStorage: () => storage,
    randomUUID,
    getDeviceType: () => "desktop",
    getReferrerHost: () => "example.com",
    invoke,
  });
  return { client, storage, invoke, randomUUID };
}

describe("analytics client", () => {
  it("generates and stores a random visitor ID, sending only the page event fields", async () => {
    const { client, storage, invoke, randomUUID } = createClient();

    await expect(client.recordPageView("/projects", "navigation-1")).resolves.toBe(true);

    expect(randomUUID).toHaveBeenCalledOnce();
    expect(storage.setItem).toHaveBeenCalledWith("portfolio.analytics.visitor-id", visitorId);
    expect(invoke).toHaveBeenCalledWith({
      event_type: "page_view",
      visitor_id: visitorId,
      page_path: "/projects",
      referrer_host: "example.com",
      device_type: "desktop",
    });
  });

  it("reuses a saved visitor ID without generating another one", async () => {
    const { client, storage, invoke, randomUUID } = createClient({
      storedVisitorId: visitorId,
    });

    await client.recordPageView("/", "navigation-1");
    await client.recordPageView("/projects", "navigation-2");

    expect(randomUUID).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(invoke).toHaveBeenCalledTimes(2);
    expect(invoke).toHaveBeenNthCalledWith(2, expect.objectContaining({ visitor_id: visitorId }));
  });

  it("deduplicates rerenders for the same navigation but records a new navigation", async () => {
    const { client, invoke } = createClient();

    await expect(client.recordPageView("/projects", "navigation-1")).resolves.toBe(true);
    await expect(client.recordPageView("/projects", "navigation-1")).resolves.toBe(false);
    await expect(client.recordPageView("/projects", "navigation-2")).resolves.toBe(true);

    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it.each([
    "/admin",
    "/admin/certifications",
    "/reinitialiser-mot-de-passe",
    "/%61dmin/certifications",
    "/projects?private=true",
  ])("does not send page views for excluded path %s", async (pagePath) => {
    const { client, storage, invoke } = createClient();

    await expect(client.recordPageView(pagePath, "navigation-1")).resolves.toBe(false);

    expect(storage.getItem).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
  });

  it("does not send clicks from excluded routes", async () => {
    const { client, invoke } = createClient();

    await expect(client.recordClick("cv", "/admin")).resolves.toBe(false);

    expect(invoke).not.toHaveBeenCalled();
  });

  it("sends an allowed project click with its slug only", async () => {
    const { client, invoke } = createClient();

    await expect(client.recordClick("project", "/projects", "portfolio-project")).resolves.toBe(
      true,
    );

    expect(invoke).toHaveBeenCalledWith({
      event_type: "click",
      visitor_id: visitorId,
      page_path: "/projects",
      referrer_host: "example.com",
      device_type: "desktop",
      click_target: "project",
      click_target_id: "portfolio-project",
    });
  });

  it("sends other allowed click targets without a project slug", async () => {
    const { client, invoke } = createClient();

    await client.recordClick("linkedin", "/", undefined);

    expect(invoke).toHaveBeenCalledWith({
      event_type: "click",
      visitor_id: visitorId,
      page_path: "/",
      referrer_host: "example.com",
      device_type: "desktop",
      click_target: "linkedin",
    });
  });

  it("rejects invalid click targets and project slugs before sending", async () => {
    const { client, invoke } = createClient();

    await expect(client.recordClick("other" as "cv", "/", undefined)).rejects.toThrow(
      "Analytics click target is invalid.",
    );
    await expect(client.recordClick("project", "/", "bad--slug")).rejects.toThrow(
      "Analytics project click requires a valid project slug.",
    );

    expect(invoke).not.toHaveBeenCalled();
  });

  it("does not retry a failed page-view request on a repeated render", async () => {
    const invoke = vi.fn(async () => {
      throw new Error("network failure");
    });
    const { client } = createClient({ invoke });

    await expect(client.recordPageView("/", "navigation-1")).rejects.toThrow("network failure");
    await expect(client.recordPageView("/", "navigation-1")).resolves.toBe(false);

    expect(invoke).toHaveBeenCalledOnce();
  });

  it("fails explicitly if local storage cannot persist the visitor ID", async () => {
    const { client } = createClient();
    const storageErrorClient = createAnalyticsClient({
      isBrowser: () => true,
      getStorage: () => ({
        getItem: () => {
          throw new Error("storage disabled");
        },
        setItem: () => {},
      }),
      randomUUID: () => visitorId,
      getDeviceType: () => "unknown",
      getReferrerHost: () => null,
      invoke: vi.fn(async () => {}),
    });

    await expect(storageErrorClient.recordPageView("/", "navigation-1")).rejects.toThrow(
      "Analytics visitor storage is unavailable.",
    );
    await expect(client.recordPageView("/", "navigation-1")).resolves.toBe(true);
  });
});

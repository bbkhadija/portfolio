import { afterEach, describe, expect, it, vi } from "vitest";
import {
  hashVisitorId,
  type AnalyticsInsert,
} from "../../supabase/functions/record-analytics/core.ts";
import { createRecordAnalyticsHandler } from "../../supabase/functions/record-analytics/handler.ts";

const origin = "https://portfolio.example";
const visitorId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const visitorHash = "a".repeat(64);

function createHandler(
  overrides: Partial<{
    isConfigured: boolean;
    hashVisitorId: (id: string) => Promise<string>;
    insertEvent: (event: AnalyticsInsert) => Promise<void>;
  }> = {},
) {
  const insertEvent = vi.fn(overrides.insertEvent ?? (async () => {}));
  const handler = createRecordAnalyticsHandler({
    allowedOrigins: new Set([origin]),
    isConfigured: overrides.isConfigured ?? true,
    hashVisitorId: overrides.hashVisitorId ?? (async () => visitorHash),
    insertEvent,
  });
  return { handler, insertEvent };
}

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("https://supabase.example/functions/v1/record-analytics", {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

function pageView(overrides: Record<string, unknown> = {}) {
  return {
    event_type: "page_view",
    visitor_id: visitorId,
    page_path: "/projects",
    device_type: "desktop",
    referrer_host: "example.com",
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("record analytics endpoint", () => {
  it("accepts a page view and inserts only the table's writable event columns", async () => {
    const { handler, insertEvent } = createHandler();

    const response = await handler(post(pageView()));

    expect(response.status).toBe(204);
    expect(insertEvent).toHaveBeenCalledWith({
      event_type: "page_view",
      visitor_hash: visitorHash,
      page_path: "/projects",
      referrer_host: "example.com",
      device_type: "desktop",
      click_target: null,
      click_target_id: null,
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it.each([
    ["cv", undefined],
    ["linkedin", undefined],
    ["email", undefined],
    ["project", "portfolio-project"],
  ] as const)("accepts an allowed %s click", async (clickTarget, clickTargetId) => {
    const { handler, insertEvent } = createHandler();
    const body = {
      event_type: "click",
      visitor_id: visitorId,
      page_path: "/",
      device_type: "mobile",
      click_target: clickTarget,
      ...(clickTargetId ? { click_target_id: clickTargetId } : {}),
    };

    const response = await handler(post(body));

    expect(response.status).toBe(204);
    expect(insertEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event_type: "click",
        click_target: clickTarget,
        click_target_id: clickTargetId ?? null,
      }),
    );
  });

  it("handles preflight only for an allowed origin", async () => {
    const { handler, insertEvent } = createHandler();
    const response = await handler(
      new Request("https://supabase.example/functions/v1/record-analytics", {
        method: "OPTIONS",
        headers: { Origin: origin },
      }),
    );
    const denied = await handler(
      new Request("https://supabase.example/functions/v1/record-analytics", {
        method: "OPTIONS",
        headers: { Origin: "https://attacker.example" },
      }),
    );

    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(origin);
    expect(denied.status).toBe(403);
    expect(denied.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(insertEvent).not.toHaveBeenCalled();
  });

  it("rejects extra fields, including raw visitor or network identifiers", async () => {
    const { handler, insertEvent } = createHandler();

    const response = await handler(
      post(pageView({ visitor_hash: visitorHash, ip_address: "192.0.2.1" })),
    );

    expect(response.status).toBe(400);
    expect(insertEvent).not.toHaveBeenCalled();
  });

  it.each([
    "/admin",
    "/admin/projects",
    "/reinitialiser-mot-de-passe",
    "/%61dmin/projects",
    "/projects?private=true",
    "/projects#section",
  ])("rejects non-public or non-normalized page path %s", async (pagePath) => {
    const { handler, insertEvent } = createHandler();

    const response = await handler(post(pageView({ page_path: pagePath })));

    expect(response.status).toBe(400);
    expect(insertEvent).not.toHaveBeenCalled();
  });

  it.each([
    { click_target: "other" },
    { click_target: "project" },
    { click_target: "project", click_target_id: "bad--slug" },
    { click_target: "email", click_target_id: "unexpected" },
  ])("rejects invalid click payloads", async (clickFields) => {
    const { handler, insertEvent } = createHandler();
    const response = await handler(
      post({
        event_type: "click",
        visitor_id: visitorId,
        page_path: "/",
        device_type: "unknown",
        ...clickFields,
      }),
    );

    expect(response.status).toBe(400);
    expect(insertEvent).not.toHaveBeenCalled();
  });

  it("rejects request bodies larger than 8 KiB", async () => {
    const { handler, insertEvent } = createHandler();
    const response = await handler(post(pageView({ extra: "x".repeat(9000) })));

    expect(response.status).toBe(413);
    expect(insertEvent).not.toHaveBeenCalled();
  });

  it("returns a generic error when insertion fails without logging event data", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { handler } = createHandler({
      insertEvent: async () => {
        throw new Error("database detail containing private data");
      },
    });

    const response = await handler(post(pageView()));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "Analytics service unavailable.",
    });
    expect(log).toHaveBeenCalledWith("Analytics event processing failed.");
    expect(log).not.toHaveBeenCalledWith(expect.stringContaining("private data"));
  });

  it("produces a stable HMAC-SHA-256 visitor hash, not the raw identifier", async () => {
    const first = await hashVisitorId(visitorId, "s".repeat(32));
    const second = await hashVisitorId(visitorId, "s".repeat(32));
    const differentSecret = await hashVisitorId(visitorId, "t".repeat(32));

    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(first).toBe(second);
    expect(first).not.toBe(visitorId);
    expect(first).not.toBe(differentSecret);
  });
});

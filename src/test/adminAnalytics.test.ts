import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@/lib/supabase", () => ({
  requireSupabase: () => ({ rpc }),
}));

import {
  fetchAdminAnalytics,
  getAnalyticsRpcRange,
  transformAdminAnalyticsRows,
  type AdminAnalyticsAggregateRow,
} from "@/lib/admin-analytics";

function row(
  metric: AdminAnalyticsAggregateRow["metric"],
  values: Partial<AdminAnalyticsAggregateRow> = {},
): AdminAnalyticsAggregateRow {
  return {
    metric,
    bucket: null,
    dimension: null,
    event_count: 0,
    unique_visitors: 0,
    ...values,
  };
}

describe("admin analytics RPC", () => {
  beforeEach(() => rpc.mockReset());

  it("uses the aggregate RPC with an inclusive UI end date converted to an exclusive timestamp", async () => {
    rpc.mockResolvedValue({
      data: [row("total", { event_count: 7 }), row("click_total", { event_count: 2 })],
      error: null,
    });

    await fetchAdminAnalytics({
      fromDay: "2026-01-01",
      throughDay: "2026-01-31",
      granularity: "week",
    });

    expect(rpc).toHaveBeenCalledOnce();
    expect(rpc).toHaveBeenCalledWith("admin_analytics_aggregate", {
      p_from: "2026-01-01T00:00:00.000Z",
      p_to: "2026-02-01T00:00:00.000Z",
      p_granularity: "week",
    });
  });

  it("enforces the 366-day maximum and returns an exclusive end timestamp", () => {
    expect(getAnalyticsRpcRange("2025-01-01", "2026-01-01")).toEqual({
      valid: true,
      p_from: "2025-01-01T00:00:00.000Z",
      p_to: "2026-01-02T00:00:00.000Z",
    });
    expect(getAnalyticsRpcRange("2025-01-01", "2026-01-02")).toEqual({
      valid: false,
      reason: "too_long",
    });
  });

  it("does not call Supabase when the period is invalid", async () => {
    await expect(
      fetchAdminAnalytics({
        fromDay: "2026-02-01",
        throughDay: "2026-01-01",
        granularity: "day",
      }),
    ).rejects.toThrow("La date de début doit précéder la date de fin.");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("surfaces RPC errors instead of showing fallback statistics", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: "Administrator access required." },
    });

    await expect(
      fetchAdminAnalytics({
        fromDay: "2026-01-01",
        throughDay: "2026-01-31",
        granularity: "day",
      }),
    ).rejects.toThrow("Administrator access required.");
  });

  it("transforms aggregate rows into the dashboard sections", () => {
    const stats = transformAdminAnalyticsRows([
      row("total", { event_count: 10, unique_visitors: 8 }),
      row("click_total", { event_count: 5, unique_visitors: 3 }),
      row("time_series", {
        bucket: "2026-01-01T00:00:00.000Z",
        event_count: 10,
      }),
      row("page", { dimension: "/contact", event_count: 4, unique_visitors: 3 }),
      row("source", { dimension: "(direct)", event_count: 6, unique_visitors: 5 }),
      row("device", { dimension: "mobile", event_count: 7, unique_visitors: 5 }),
      row("click", { dimension: "cv", event_count: 2 }),
      row("click", { dimension: "project:one-project", event_count: 1 }),
      row("click", { dimension: "project:other-project", event_count: 2 }),
    ]);

    expect(stats).toEqual({
      visits: 10,
      uniqueVisitors: 8,
      clicks: 5,
      timeSeries: [{ bucket: "2026-01-01T00:00:00.000Z", visits: 10 }],
      pages: [{ label: "/contact", visits: 4, uniqueVisitors: 3 }],
      sources: [{ label: "(direct)", visits: 6, uniqueVisitors: 5 }],
      devices: [{ label: "mobile", visits: 7, uniqueVisitors: 5 }],
      clickBreakdown: [
        { target: "cv", clicks: 2 },
        { target: "linkedin", clicks: 0 },
        { target: "email", clicks: 0 },
        { target: "project", clicks: 3 },
      ],
    });
  });

  it("rejects aggregate responses missing the total rows", () => {
    expect(() => transformAdminAnalyticsRows([])).toThrow(
      "La réponse des statistiques est incomplète.",
    );
  });

  it("returns zero totals and empty breakdowns when the period has no events", () => {
    expect(transformAdminAnalyticsRows([row("total"), row("click_total")])).toEqual({
      visits: 0,
      uniqueVisitors: 0,
      clicks: 0,
      timeSeries: [],
      pages: [],
      sources: [],
      devices: [],
      clickBreakdown: [
        { target: "cv", clicks: 0 },
        { target: "linkedin", clicks: 0 },
        { target: "email", clicks: 0 },
        { target: "project", clicks: 0 },
      ],
    });
  });
});

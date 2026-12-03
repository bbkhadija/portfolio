import { requireSupabase } from "./supabase";

export type AnalyticsGranularity = "day" | "week" | "month";

export type AdminAnalyticsMetric =
  "total" | "click_total" | "time_series" | "page" | "source" | "device" | "click";

export type AdminAnalyticsAggregateRow = {
  metric: AdminAnalyticsMetric;
  bucket: string | null;
  dimension: string | null;
  event_count: number;
  unique_visitors: number;
};

export type AnalyticsRangeError = "invalid_date" | "reversed" | "too_long";

export type AnalyticsRpcRange =
  { valid: true; p_from: string; p_to: string } | { valid: false; reason: AnalyticsRangeError };

export type AnalyticsDimensionStat = {
  label: string;
  visits: number;
  uniqueVisitors: number;
};

export type AnalyticsTimePoint = {
  bucket: string;
  visits: number;
};

export type AnalyticsClickStat = {
  target: "cv" | "linkedin" | "email" | "project";
  clicks: number;
};

export type AdminAnalytics = {
  visits: number;
  uniqueVisitors: number;
  clicks: number;
  timeSeries: AnalyticsTimePoint[];
  pages: AnalyticsDimensionStat[];
  sources: AnalyticsDimensionStat[];
  devices: AnalyticsDimensionStat[];
  clickBreakdown: AnalyticsClickStat[];
};

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 366;
const CLICK_TARGETS = ["cv", "linkedin", "email", "project"] as const;

function parseDateInput(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

export function getAnalyticsRpcRange(fromDay: string, throughDay: string): AnalyticsRpcRange {
  const from = parseDateInput(fromDay);
  const through = parseDateInput(throughDay);
  if (!from || !through) return { valid: false, reason: "invalid_date" };
  if (through < from) return { valid: false, reason: "reversed" };

  const toExclusive = new Date(through);
  toExclusive.setUTCDate(toExclusive.getUTCDate() + 1);
  if ((toExclusive.valueOf() - from.valueOf()) / DAY_MS > MAX_RANGE_DAYS) {
    return { valid: false, reason: "too_long" };
  }

  return {
    valid: true,
    p_from: from.toISOString(),
    p_to: toExclusive.toISOString(),
  };
}

function sortByVisits(stats: AnalyticsDimensionStat[]): AnalyticsDimensionStat[] {
  return stats.sort(
    (left, right) => right.visits - left.visits || left.label.localeCompare(right.label),
  );
}

export function transformAdminAnalyticsRows(rows: AdminAnalyticsAggregateRow[]): AdminAnalytics {
  const totals = rows.find((row) => row.metric === "total");
  const clickTotals = rows.find((row) => row.metric === "click_total");
  if (!totals || !clickTotals) {
    throw new Error("La réponse des statistiques est incomplète.");
  }

  const dimensions = (metric: "page" | "source" | "device") =>
    sortByVisits(
      rows.flatMap((row) =>
        row.metric === metric && row.dimension !== null
          ? [
              {
                label: row.dimension,
                visits: row.event_count,
                uniqueVisitors: row.unique_visitors,
              },
            ]
          : [],
      ),
    );

  const clickCounts = new Map<(typeof CLICK_TARGETS)[number], number>(
    CLICK_TARGETS.map((target) => [target, 0]),
  );
  for (const row of rows) {
    if (row.metric !== "click" || !row.dimension) continue;
    const target = row.dimension.startsWith("project:") ? "project" : row.dimension;
    const clickTarget = CLICK_TARGETS.find((allowedTarget) => allowedTarget === target);
    if (clickTarget) {
      clickCounts.set(clickTarget, (clickCounts.get(clickTarget) ?? 0) + row.event_count);
    }
  }

  return {
    visits: totals.event_count,
    uniqueVisitors: totals.unique_visitors,
    clicks: clickTotals.event_count,
    timeSeries: rows
      .flatMap((row) =>
        row.metric === "time_series" && row.bucket !== null
          ? [{ bucket: row.bucket, visits: row.event_count }]
          : [],
      )
      .sort((left, right) => left.bucket.localeCompare(right.bucket)),
    pages: dimensions("page"),
    sources: dimensions("source"),
    devices: dimensions("device"),
    clickBreakdown: CLICK_TARGETS.map((target) => ({
      target,
      clicks: clickCounts.get(target) ?? 0,
    })),
  };
}

export async function fetchAdminAnalytics({
  fromDay,
  throughDay,
  granularity,
}: {
  fromDay: string;
  throughDay: string;
  granularity: AnalyticsGranularity;
}): Promise<AdminAnalytics> {
  const range = getAnalyticsRpcRange(fromDay, throughDay);
  if (!range.valid) {
    const message =
      range.reason === "too_long"
        ? "La période ne peut pas dépasser 366 jours."
        : range.reason === "reversed"
          ? "La date de début doit précéder la date de fin."
          : "La période sélectionnée est invalide.";
    throw new Error(message);
  }

  const { data, error } = await requireSupabase().rpc("admin_analytics_aggregate", {
    p_from: range.p_from,
    p_to: range.p_to,
    p_granularity: granularity,
  });
  if (error) throw new Error(error.message);
  if (!Array.isArray(data)) {
    throw new Error("La réponse des statistiques est incomplète.");
  }
  return transformAdminAnalyticsRows(data as AdminAnalyticsAggregateRow[]);
}

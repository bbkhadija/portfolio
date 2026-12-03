import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { AdminTitle, inputCls } from "@/components/admin/fields";
import {
  fetchAdminAnalytics,
  getAnalyticsRpcRange,
  type AnalyticsDimensionStat,
  type AnalyticsGranularity,
  type AnalyticsRangeError,
} from "@/lib/admin-analytics";

export const Route = createFileRoute("/admin/statistiques")({ component: Statistics });

const chartConfig = {
  visits: { label: "Visites", color: "var(--chart-1)" },
} satisfies ChartConfig;

const numberFormat = new Intl.NumberFormat("fr-FR");

function dateInputValue(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function rangeErrorMessage(reason: AnalyticsRangeError): string {
  switch (reason) {
    case "too_long":
      return "La période ne peut pas dépasser 366 jours.";
    case "reversed":
      return "La date de début doit précéder la date de fin.";
    default:
      return "Sélectionnez une période valide.";
  }
}

function Statistics() {
  const [throughDay, setThroughDay] = useState(() => dateInputValue(new Date()));
  const [fromDay, setFromDay] = useState(() => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - 29);
    return dateInputValue(date);
  });
  const [granularity, setGranularity] = useState<AnalyticsGranularity>("day");
  const range = getAnalyticsRpcRange(fromDay, throughDay);
  const query = useQuery({
    queryKey: ["admin", "analytics", fromDay, throughDay, granularity],
    queryFn: () => fetchAdminAnalytics({ fromDay, throughDay, granularity }),
    enabled: range.valid,
  });

  return (
    <div>
      <AdminTitle title="Statistiques" />
      <div className="mb-8 grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="block text-sm">
          <span className="font-medium">Du</span>
          <input
            type="date"
            className={`${inputCls} mt-1.5`}
            value={fromDay}
            max={throughDay}
            onChange={(event) => setFromDay(event.target.value)}
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium">Au (inclus)</span>
          <input
            type="date"
            className={`${inputCls} mt-1.5`}
            value={throughDay}
            min={fromDay}
            onChange={(event) => setThroughDay(event.target.value)}
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium">Granularité</span>
          <select
            className={`${inputCls} mt-1.5`}
            value={granularity}
            onChange={(event) => setGranularity(event.target.value as AnalyticsGranularity)}
          >
            <option value="day">Jour</option>
            <option value="week">Semaine</option>
            <option value="month">Mois</option>
          </select>
        </label>
      </div>

      {!range.valid && (
        <p className="mb-6 text-sm text-destructive" role="alert">
          {rangeErrorMessage(range.reason)}
        </p>
      )}
      {query.isLoading && (
        <p className="text-sm text-muted-foreground">Chargement des statistiques…</p>
      )}
      {query.error && (
        <p className="mb-6 text-sm text-destructive" role="alert">
          Impossible de charger les statistiques : {query.error.message}
        </p>
      )}

      {query.data && (
        <>
          <section aria-label="Résumé des statistiques" className="grid gap-4 sm:grid-cols-3">
            <SummaryCard label="Visites" value={query.data.visits} />
            <SummaryCard label="Visiteurs uniques" value={query.data.uniqueVisitors} />
            <SummaryCard label="Clics" value={query.data.clicks} />
          </section>

          {query.data.visits === 0 && query.data.clicks === 0 ? (
            <p className="mt-8 rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              Aucune donnée pour cette période.
            </p>
          ) : (
            <div className="mt-8 grid gap-6">
              <section className="rounded-lg border border-border bg-card p-5">
                <h2 className="mb-4 font-display text-2xl">Évolution des visites</h2>
                {query.data.timeSeries.length > 0 ? (
                  <ChartContainer
                    config={chartConfig}
                    className="aspect-auto h-[280px] w-full"
                    role="img"
                    aria-label="Graphique de l’évolution des visites"
                  >
                    <AreaChart data={query.data.timeSeries} accessibilityLayer>
                      <CartesianGrid vertical={false} />
                      <XAxis
                        dataKey="bucket"
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={formatBucket}
                      />
                      <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                      <Tooltip content={<ChartTooltipContent />} />
                      <Area
                        dataKey="visits"
                        type="monotone"
                        stroke="var(--color-visits)"
                        fill="var(--color-visits)"
                        fillOpacity={0.2}
                      />
                    </AreaChart>
                  </ChartContainer>
                ) : (
                  <EmptySection />
                )}
              </section>

              <div className="grid gap-6 lg:grid-cols-2">
                <DimensionSection title="Pages les plus consultées" items={query.data.pages} />
                <DimensionSection
                  title="Sources du trafic"
                  items={query.data.sources}
                  displayLabel={(label) => (label === "(direct)" ? "Accès direct" : label)}
                />
                <DimensionSection
                  title="Appareils"
                  items={query.data.devices}
                  displayLabel={deviceLabel}
                />
                <ClickSection items={query.data.clickBreakdown} />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function formatBucket(value: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(value));
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <article className="rounded-lg border border-border bg-card p-5">
      <h2 className="text-sm text-muted-foreground">{label}</h2>
      <p className="mt-2 font-display text-4xl">{numberFormat.format(value)}</p>
    </article>
  );
}

function DimensionSection({
  title,
  items,
  displayLabel = (label) => label,
}: {
  title: string;
  items: AnalyticsDimensionStat[];
  displayLabel?: (label: string) => string;
}) {
  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <h2 className="mb-4 font-display text-2xl">{title}</h2>
      {items.length > 0 ? (
        <ul className="space-y-3">
          {items.slice(0, 10).map((item) => (
            <li
              key={item.label}
              className="flex items-center justify-between gap-4 text-sm"
              title={`${numberFormat.format(item.uniqueVisitors)} visiteurs uniques`}
            >
              <span className="min-w-0 break-all text-muted-foreground">
                {displayLabel(item.label)}
              </span>
              <span className="shrink-0 font-semibold">{numberFormat.format(item.visits)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptySection />
      )}
    </section>
  );
}

function ClickSection({
  items,
}: {
  items: { target: "cv" | "linkedin" | "email" | "project"; clicks: number }[];
}) {
  const maxClicks = Math.max(...items.map((item) => item.clicks), 1);
  const labels = {
    cv: "CV",
    linkedin: "LinkedIn",
    email: "Email",
    project: "Projets",
  };
  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <h2 className="mb-4 font-display text-2xl">Répartition des clics</h2>
      {items.some((item) => item.clicks > 0) ? (
        <ul className="space-y-4">
          {items.map((item) => (
            <li key={item.target}>
              <div className="mb-1 flex justify-between gap-4 text-sm">
                <span>{labels[item.target]}</span>
                <span className="font-semibold">{numberFormat.format(item.clicks)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-accent"
                  style={{ width: `${(item.clicks / maxClicks) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptySection />
      )}
    </section>
  );
}

function deviceLabel(device: string): string {
  switch (device) {
    case "mobile":
      return "Mobile";
    case "tablet":
      return "Tablette";
    case "desktop":
      return "Ordinateur";
    default:
      return "Inconnu";
  }
}

function EmptySection() {
  return <p className="text-sm text-muted-foreground">Aucune donnée pour cette période.</p>;
}

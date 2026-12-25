"use client";

import { useState } from "react";
import {
  formatCompactZarCents,
  formatCount,
  formatZarCents,
  type BiCategoryRow,
  type BiCityRow,
  type BiPayoutStatusRow,
  type BiRevenuePoint,
} from "@/lib/admin-bi";

/** Dual-metric interactive SVG chart for Revenue (bars) & Ticket Sales (gold line) in the Azantix identity. */
export function RevenueTicketsChart({ data }: { data: BiRevenuePoint[] }) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (!data.length) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-line text-sm text-paper/70">
        No paid orders or ticket sales recorded in this period yet.
      </div>
    );
  }

  const width = 680;
  const height = 240;
  const padLeft = 64;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxRev = Math.max(...data.map((d) => d.revenueCents), 100);
  const maxTkt = Math.max(...data.map((d) => d.ticketsSold), 1);

  const stepX = plotW / Math.max(data.length, 1);
  const barW = Math.max(8, Math.min(34, stepX * 0.56));

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const linePoints = data
    .map((d, i) => {
      const cx = padLeft + i * stepX + stepX / 2;
      const cy = padTop + plotH - (d.ticketsSold / maxTkt) * plotH;
      return `${cx.toFixed(1)},${cy.toFixed(1)}`;
    })
    .join(" ");

  const active = hovered != null ? data[hovered] : null;
  const labelStride = Math.max(1, Math.ceil(data.length / 7));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-paper/70">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-gold/80" /> Gross Revenue (R)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full bg-success" /> Tickets Sold
          </span>
        </div>
        {active ? (
          <div className="rounded-full border border-gold/40 bg-gold/10 px-3 py-1 font-medium text-paper">
            <span className="text-gold">{active.bucket}</span> · {formatZarCents(active.revenueCents)} ·{" "}
            {formatCount(active.ticketsSold)} tickets · {formatCount(active.ordersCount)} orders
          </div>
        ) : (
          <span>Hover or tap a bar for exact figures</span>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-56 w-full min-w-[320px] select-none"
          role="img"
          aria-label="Revenue and ticket sales trend chart"
        >
          {yTicks.map((t) => {
            const y = padTop + plotH - t * plotH;
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="var(--line)"
                  strokeDasharray={t === 0 ? undefined : "3 4"}
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--muted)"
                >
                  {formatCompactZarCents(Math.round(maxRev * t))}
                </text>
              </g>
            );
          })}

          {data.map((d, i) => {
            const x = padLeft + i * stepX + (stepX - barW) / 2;
            const barH = Math.max(2, (d.revenueCents / maxRev) * plotH);
            const y = padTop + plotH - barH;
            const isHovered = hovered === i;
            return (
              <g
                key={d.bucket}
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(i)}
                onBlur={() => setHovered(null)}
                tabIndex={0}
                className="cursor-pointer outline-none"
              >
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={4}
                  fill="var(--gold)"
                  fillOpacity={isHovered ? 1 : 0.72}
                />
                {i % labelStride === 0 && (
                  <text
                    x={padLeft + i * stepX + stepX / 2}
                    y={height - 10}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--muted)"
                  >
                    {d.bucket.slice(5)}
                  </text>
                )}
              </g>
            );
          })}

          {data.length > 1 && (
            <polyline
              fill="none"
              stroke="var(--success)"
              strokeWidth={2.2}
              strokeLinejoin="round"
              strokeLinecap="round"
              points={linePoints}
              pointerEvents="none"
            />
          )}

          {data.map((d, i) => {
            const cx = padLeft + i * stepX + stepX / 2;
            const cy = padTop + plotH - (d.ticketsSold / maxTkt) * plotH;
            return (
              <circle
                key={`pt-${d.bucket}`}
                cx={cx}
                cy={cy}
                r={hovered === i ? 5 : 3}
                fill="var(--success)"
                stroke="var(--card-bg)"
                strokeWidth={1.5}
                pointerEvents="none"
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}

const PAYOUT_COLORS: Record<string, string> = {
  PAID: "bg-success",
  PENDING: "bg-gold",
  APPROVED: "bg-gold/75",
  SCHEDULED: "bg-gold/55",
  PROCESSING: "bg-gold/45",
  HELD: "bg-paper/40",
  FAILED: "bg-danger",
};

/** Horizontal stacked pipeline bar + exact ZAR status rows for Payouts. */
export function PayoutPipelineChart({ data }: { data: BiPayoutStatusRow[] }) {
  const totalCents = data.reduce((acc, r) => acc + r.amountCents, 0);
  const totalCount = data.reduce((acc, r) => acc + r.count, 0);

  if (!data.length) {
    return (
      <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-line text-sm text-paper/70">
        No payout records in this period.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <div>
          <p className="text-xs uppercase tracking-wide text-paper/70">Total pipeline</p>
          <p className="font-display text-2xl">{formatZarCents(totalCents)}</p>
        </div>
        <span className="rounded-full bg-white/5 px-2.5 py-1 text-xs font-semibold text-paper/75">
          {formatCount(totalCount)} payouts
        </span>
      </div>

      <div
        className="flex h-3.5 w-full overflow-hidden rounded-full bg-line/50"
        role="img"
        aria-label="Payout pipeline status distribution"
      >
        {data.map((row) => {
          const pct = totalCents > 0 ? Math.max(4, (row.amountCents / totalCents) * 100) : 100 / data.length;
          return (
            <div
              key={row.status}
              style={{ width: `${pct}%` }}
              className={`${PAYOUT_COLORS[row.status] ?? "bg-gold/50"} transition-all`}
              title={`${row.status}: ${formatZarCents(row.amountCents)} (${row.count})`}
            />
          );
        })}
      </div>

      <ul className="space-y-2">
        {data.map((row) => {
          const share = totalCents > 0 ? Math.round((row.amountCents / totalCents) * 100) : 0;
          return (
            <li key={row.status} className="flex items-center justify-between gap-2 text-sm">
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${PAYOUT_COLORS[row.status] ?? "bg-gold/50"}`} />
                <span className="font-semibold">{row.status}</span>
                <span className="text-xs text-paper/70">({formatCount(row.count)})</span>
              </div>
              <div className="text-right">
                <span className="font-semibold">{formatZarCents(row.amountCents)}</span>
                <span className="ml-2 text-xs text-paper/70">{share}%</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Toggleable horizontal ranked bars for Events & Revenue by City or Category. */
export function CityCategoryRankedChart({
  cities,
  categories,
  selectedCity,
  onSelectCity,
}: {
  cities: BiCityRow[];
  categories: BiCategoryRow[];
  selectedCity: string;
  onSelectCity: (city: string) => void;
}) {
  const [mode, setMode] = useState<"city" | "category">("city");
  const rows =
    mode === "city"
      ? cities.slice(0, 7).map((c) => ({
          key: c.city,
          label: c.city,
          eventsCount: c.eventsCount,
          ticketsSold: c.ticketsSold,
          revenueCents: c.revenueCents,
        }))
      : categories.slice(0, 7).map((c) => ({
          key: c.category,
          label: c.category,
          eventsCount: c.eventsCount,
          ticketsSold: c.ticketsSold,
          revenueCents: c.revenueCents,
        }));

  const maxVal = Math.max(...rows.map((r) => Math.max(r.revenueCents, r.ticketsSold * 100, r.eventsCount * 100)), 1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-lg">Events &amp; Revenue Breakdown</h3>
          <p className="text-xs text-paper/70">
            {mode === "city" ? "Click a city to filter the dashboard" : "Performance across event categories"}
          </p>
        </div>
        <div className="inline-flex rounded-full border border-line bg-page p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode("city")}
            className={`rounded-full px-3 py-1 transition ${mode === "city" ? "bg-gold text-ink" : "text-paper/70 hover:text-paper"}`}
          >
            By City
          </button>
          <button
            type="button"
            onClick={() => setMode("category")}
            className={`rounded-full px-3 py-1 transition ${mode === "category" ? "bg-gold text-ink" : "text-paper/70 hover:text-paper"}`}
          >
            By Category
          </button>
        </div>
      </div>

      {!rows.length ? (
        <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-line text-sm text-paper/70">
          No {mode === "city" ? "city" : "category"} data available yet.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => {
            const metric = r.revenueCents > 0 ? r.revenueCents : Math.max(r.ticketsSold * 100, r.eventsCount * 100);
            const widthPct = Math.max(6, Math.round((metric / maxVal) * 100));
            const isSelected = mode === "city" && selectedCity.toLowerCase() === r.label.toLowerCase();
            return (
              <div key={r.key} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-sm">
                  {mode === "city" ? (
                    <button
                      type="button"
                      onClick={() => onSelectCity(isSelected ? "all" : r.label)}
                      className={`truncate text-left font-semibold transition hover:text-gold ${isSelected ? "text-gold underline" : ""}`}
                    >
                      {r.label}
                    </button>
                  ) : (
                    <span className="truncate font-semibold capitalize">{r.label}</span>
                  )}
                  <span className="shrink-0 text-xs text-paper/70">
                    <strong className="text-paper">{formatZarCents(r.revenueCents)}</strong> · {formatCount(r.ticketsSold)} tix ·{" "}
                    {formatCount(r.eventsCount)} ev
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-line/50">
                  <div
                    className={`h-full rounded-full transition-all ${isSelected ? "bg-success" : "bg-gold"}`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

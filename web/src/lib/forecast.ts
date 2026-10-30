// Sell-out forecast wording (pure, testable).

export type Forecast = {
  enoughData: boolean; ratePerDay: number; rateLow: number; rateHigh: number;
  daysToSellOut: number | null; daysLow: number | null; daysHigh: number | null;
  projectedSoldPct: number; sellsOutBeforeEvent: boolean; summary: string;
};

/** "3–6 days" style range, or a plain fallback when the server has no range. */
export function dayRange(f: Forecast): string {
  if (!f.enoughData) return "Not enough sales yet";
  if (f.daysToSellOut == null) return "Not on track to sell out";
  const lo = Math.max(0, Math.round(f.daysLow ?? f.daysToSellOut));
  const hi = Math.round(f.daysHigh ?? f.daysToSellOut);
  return lo === hi ? `About ${lo} day${lo === 1 ? "" : "s"}` : `${lo}–${hi} days`;
}

export const ALERT_KIND: Record<string, string> = {
  milestone: "Sales milestone",
  slow_sales: "Slow sales",
  gate_queue: "Gate queue",
};

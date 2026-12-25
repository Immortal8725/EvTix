// Quick filters on the default Explore screen: All, Tonight, This weekend, Free, Under R100.
// Pure (no "@/" imports) so node:test can load it. All dates are judged in South African time (SAST, UTC+2).

export type QuickFilter = "all" | "tonight" | "weekend" | "free" | "under100";

export const QUICK_FILTERS: { id: QuickFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "tonight", label: "Tonight" },
  { id: "weekend", label: "This weekend" },
  { id: "free", label: "Free" },
  { id: "under100", label: "Under R100" },
];

export type QuickEvent = {
  startDateTime: string;
  endDateTime?: string | null;
  fromPrice?: number | string | null;
  listingType?: string | null;
};

const SAST_MS = 2 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function parseQuickFilter(value: string | null | undefined): QuickFilter {
  return QUICK_FILTERS.some((f) => f.id === value) ? (value as QuickFilter) : "all";
}

/** Start of the SAST calendar day that contains `now`, as a UTC timestamp. */
function sastDayStart(now: Date): number {
  const local = new Date(now.getTime() + SAST_MS);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - SAST_MS;
}

/** Tonight: starts today (SAST), or is already running and ends today or later tonight. */
export function tonightWindow(now = new Date()) {
  const start = sastDayStart(now);
  return { start, end: start + DAY_MS };
}

/** This weekend: Friday 00:00 to Monday 00:00 SAST. On Sat/Sun it is the current weekend; Mon–Thu the coming one. */
export function weekendWindowSast(now = new Date()) {
  const dayStart = sastDayStart(now);
  const dow = new Date(dayStart + SAST_MS).getUTCDay(); // 0 Sun … 6 Sat
  const offset = dow === 0 ? -2 : dow === 6 ? -1 : dow === 5 ? 0 : 5 - dow;
  const fri = dayStart + offset * DAY_MS;
  return { start: fri, end: fri + 3 * DAY_MS };
}

function price(e: QuickEvent): number | null {
  if (e.fromPrice == null || e.fromPrice === "") return null;
  const n = Number(e.fromPrice);
  return Number.isFinite(n) ? n : null;
}

/** Free: a listed price of R0. Drop-in activities need no ticket, so they count as free too. */
export function isFreeEvent(e: QuickEvent): boolean {
  if (e.listingType === "drop_in") return true;
  return price(e) === 0;
}

export function matchesQuickFilter(e: QuickEvent, filter: QuickFilter, now = new Date()): boolean {
  const start = new Date(e.startDateTime).getTime();
  switch (filter) {
    case "tonight": {
      if (Number.isNaN(start)) return false;
      const w = tonightWindow(now);
      return start >= w.start && start < w.end;
    }
    case "weekend": {
      if (Number.isNaN(start)) return false;
      const w = weekendWindowSast(now);
      return start >= w.start && start < w.end;
    }
    case "free":
      return isFreeEvent(e);
    case "under100": {
      if (isFreeEvent(e)) return true;
      const p = price(e);
      return p != null && p < 100;
    }
    default:
      return true;
  }
}

export function applyQuickFilter<T extends QuickEvent>(events: T[], filter: QuickFilter, now = new Date()): T[] {
  return filter === "all" ? events : events.filter((e) => matchesQuickFilter(e, filter, now));
}

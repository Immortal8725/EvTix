/** Pure helpers for the home-page hero carousel (kept free of React so node tests can cover them). */
export const HERO_MAX = 5;
export const HERO_INTERVAL_MS = 6000;

/** Hosts next/image may optimise (must match images.remotePatterns in next.config.ts). */
const OPTIMISED = [/^images\.unsplash\.com$/i, /\.supabase\.co$/i];

export function canOptimise(src: string): boolean {
  try {
    const u = new URL(src);
    return u.protocol === "https:" && OPTIMISED.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}

/** Wraps an index into 0..count-1 (so "previous" on the first slide goes to the last). */
export function wrap(i: number, count: number): number {
  if (count <= 0) return 0;
  return ((i % count) + count) % count;
}

/** A horizontal swipe of more than 40px that is mostly sideways: -1 = next, 1 = previous, 0 = not a swipe. */
export function swipeDirection(dx: number, dy: number, threshold = 40): -1 | 0 | 1 {
  if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy) * 1.2) return 0;
  return dx < 0 ? -1 : 1;
}

/** "Sat 14 Nov · 19:00" in South African time. */
export function heroDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = new Intl.DateTimeFormat("en-ZA", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Johannesburg" }).format(d);
  const time = new Intl.DateTimeFormat("en-ZA", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Johannesburg" }).format(d);
  return `${day.replace(",", "")} · ${time}`;
}

/** ISO end time for a feature lasting `days` days from `now`; "" means no end date. */
export function featuredUntilIso(days: number, now = Date.now()): string {
  return days > 0 ? new Date(now + days * 86400000).toISOString() : "";
}

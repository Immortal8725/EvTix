/**
 * Nearby alerts on the web: when you open Azantix somewhere new, one message about upcoming events there that match
 * what you follow. Opt-in only. The browser rounds the position to a ~5 km square before anything leaves the device,
 * and the server keeps only that rough area (never a trail).
 */

export const CELL_DEG = 0.05;
export const MOVE_KM = 20;
export const SOLD_ELSEWHERE = "Tickets sold elsewhere";
export const STORE_ON = "azx.nearby.on";
export const STORE_LAST = "azx.nearby.last";
export const DIGEST_TEMPLATE = "nearby_digest";

export const RADIUS_CHOICES = [10, 30, 50, 100] as const;

export const CATEGORY_CHOICES = [
  { id: "music", label: "Music" },
  { id: "nightlife", label: "Nightlife" },
  { id: "religious", label: "Church & gospel" },
  { id: "community", label: "Community" },
  { id: "sports", label: "Sport" },
  { id: "festival", label: "Festivals" },
  { id: "comedy", label: "Comedy" },
] as const;

export type Cell = { lat: number; lng: number };
export type LastCheck = Cell & { at: number };

export type NearbySettings = {
  enabled: boolean;
  radiusKm: number;
  categories: string[];
  area: { label: string; changedAt: string | null } | null;
  consentAt: string | null;
  pushReady: boolean;
  consentText: string;
  limits?: { perAreaChange: number; perDay: number; eventsPerMessage: number };
};

export type PositionResult = {
  enabled: boolean;
  area?: string;
  moved?: boolean;
  digest?: { sent: boolean; reason?: string; count?: number; title?: string };
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Snap to the 0.05 degree grid, so the exact spot never leaves the browser. */
export function coarsen(lat: number, lng: number): Cell {
  return { lat: round2(Math.round(lat / CELL_DEG) * CELL_DEG), lng: round2(Math.round(lng / CELL_DEG) * CELL_DEG) };
}

export function kmBetween(a: Cell, b: Cell) {
  const R = 6371.0088;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Should this visit report the area? First visit after opting in: yes (the server stores it as a baseline and sends
 * nothing). After that only when the rough area moved MOVE_KM or more. The server applies the same rule again and adds
 * the town check and the rate limits.
 */
export function shouldReport(last: LastCheck | null, now: Cell): boolean {
  if (!last) return true;
  return kmBetween(last, now) >= MOVE_KM;
}

export function readLast(raw: string | null): LastCheck | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<LastCheck>;
    if (typeof v.lat !== "number" || typeof v.lng !== "number" || typeof v.at !== "number") return null;
    return { lat: v.lat, lng: v.lng, at: v.at };
  } catch {
    return null;
  }
}

export function toggleCategory(list: string[], id: string) {
  return list.includes(id) ? list.filter((c) => c !== id) : [...list, id];
}

export type DigestItem = { text: string; href: string | null; soldElsewhere: boolean };
export type Digest = { title: string; intro: string; items: DigestItem[]; footer: string };

/** Turn the stored inbox text into a title, intro line, one item per event (with its link) and the footer. */
export function parseDigest(body: string): Digest {
  const lines = (body || "").split("\n").map((l) => l.trim()).filter(Boolean);
  const title = lines[0] || "";
  const intro = lines[1] || "";
  const items: DigestItem[] = [];
  let footer = "";
  for (const l of lines.slice(2)) {
    if (!l.startsWith("•")) {
      footer = l;
      continue;
    }
    const m = l.match(/\s(\/events\/[^\s]+)$/);
    const href = m ? m[1] : null;
    const text = (m ? l.slice(0, l.length - m[0].length) : l).replace(/^•\s*/, "");
    items.push({ text, href, soldElsewhere: text.includes(SOLD_ELSEWHERE) });
  }
  return { title, intro, items, footer };
}

/** Plain-English outcome of a position report, for a toast. Empty when there is nothing worth saying. */
export function outcomeText(r: PositionResult): string {
  if (!r.enabled) return "";
  if (r.digest?.sent) return `${r.digest.title || "New events near you"}. See Messages.`;
  if (r.digest?.reason === "first_area") return `Nearby alerts are on. We'll tell you when you're somewhere new.`;
  return "";
}

// Explore page filters. The state lives in the URL so a filtered list can be shared on WhatsApp,
// and the API does the filtering so phones only download one small page at a time.

export type When = "" | "tonight" | "weekend" | "dates";

export type Filters = {
  when: When;
  from: string; // yyyy-mm-dd, only with when = "dates"
  to: string;
  free: boolean;
  students: boolean;
  campus: string; // "" | "mine" | a campus name
  near: boolean;
  radius: number; // 5 | 10 | 25 | 50
  min: number | null; // rand
  max: number | null;
  cat: string; // "all" or a category id
  city: string; // "" or a city name
};

export const RADII = [5, 10, 25, 50] as const;
export const PRICE_MAX = 1000; // slider top; at the top means "and up"
export const PRICE_STEP = 50;

export const CAMPUSES = ["TUT", "UP", "Wits", "UJ", "UNISA", "UCT", "Stellenbosch", "UWC", "CPUT", "UKZN", "DUT", "NWU", "UFS", "Rhodes", "NMU", "UL"];
export const CITIES = ["Johannesburg", "Pretoria", "Cape Town", "Durban"];

/** Rough city centres, used for Near me when the browser will not share location. */
export const CITY_CENTRES: Record<string, { lat: number; lng: number }> = {
  Johannesburg: { lat: -26.2041, lng: 28.0473 },
  Pretoria: { lat: -25.7479, lng: 28.2293 },
  "Cape Town": { lat: -33.9249, lng: 18.4241 },
  Durban: { lat: -29.8587, lng: 31.0218 },
};

export const EMPTY: Filters = {
  when: "",
  from: "",
  to: "",
  free: false,
  students: false,
  campus: "",
  near: false,
  radius: 10,
  min: null,
  max: null,
  cat: "all",
  city: "",
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function num(v: string | null): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

type Params = { get(name: string): string | null };

/** Read filters from the page URL. Unknown or broken values fall back to the default. */
export function parseFilters(p: Params): Filters {
  const when = p.get("when");
  const from = p.get("from") || "";
  const to = p.get("to") || "";
  const hasDates = DATE.test(from) || DATE.test(to);
  const r = Number(p.get("km"));
  let min = num(p.get("min"));
  let max = num(p.get("max"));
  if (min != null && max != null && min > max) [min, max] = [max, min];
  return {
    when: when === "tonight" || when === "weekend" ? when : hasDates ? "dates" : "",
    from: hasDates && DATE.test(from) ? from : "",
    to: hasDates && DATE.test(to) ? to : "",
    free: p.get("free") === "1",
    students: p.get("students") === "1",
    campus: (p.get("campus") || "").slice(0, 60),
    near: p.get("near") === "1",
    radius: (RADII as readonly number[]).includes(r) ? r : 10,
    min: min === 0 ? null : min,
    max: max != null && max >= PRICE_MAX ? null : max,
    cat: p.get("cat") || "all",
    city: (p.get("city") || "").slice(0, 60),
  };
}

/** The shareable page query (no location: coordinates never go in a link). */
export function filtersToQuery(f: Filters): string {
  const q = new URLSearchParams();
  if (f.when === "tonight" || f.when === "weekend") q.set("when", f.when);
  if (f.when === "dates") {
    if (f.from) q.set("from", f.from);
    if (f.to) q.set("to", f.to);
  }
  if (f.free) q.set("free", "1");
  if (f.students) q.set("students", "1");
  if (f.campus) q.set("campus", f.campus);
  if (f.near) {
    q.set("near", "1");
    q.set("km", String(f.radius));
  }
  if (f.min != null && f.min > 0) q.set("min", String(f.min));
  if (f.max != null && f.max < PRICE_MAX) q.set("max", String(f.max));
  if (f.cat && f.cat !== "all") q.set("cat", f.cat);
  if (f.city) q.set("city", f.city);
  return q.toString();
}

/**
 * The API query. Near me uses the live position if we have it, else the chosen city, else the saved city.
 * Returns the centre used so the page can say "within 10 km of Pretoria".
 */
export function apiQuery(
  f: Filters,
  opts: { here?: { lat: number; lng: number } | null; savedCity?: string | null; page?: number; size?: number } = {},
): { query: string; centre: string | null } {
  const q = new URLSearchParams();
  if (f.when === "tonight" || f.when === "weekend") q.set("when", f.when);
  if (f.when === "dates") {
    if (f.from) q.set("from", f.from);
    if (f.to) q.set("to", f.to);
  }
  if (f.free) q.set("free", "true");
  if (f.students) q.set("students", "true");
  if (f.campus) q.set("campus", f.campus);
  if (f.min != null && f.min > 0) q.set("minPrice", String(f.min));
  if (f.max != null && f.max < PRICE_MAX) q.set("maxPrice", String(f.max));
  if (f.cat && f.cat !== "all") q.set("category", f.cat);
  if (f.city) q.set("city", f.city);
  let centre: string | null = null;
  if (f.near) {
    const fallback = f.city || opts.savedCity || "";
    const point = opts.here || CITY_CENTRES[fallback] || null;
    if (point) {
      q.set("lat", point.lat.toFixed(4));
      q.set("lng", point.lng.toFixed(4));
      q.set("radiusKm", String(f.radius));
      centre = opts.here ? "you" : fallback;
    }
  }
  if (opts.page) q.set("page", String(opts.page));
  q.set("size", String(opts.size ?? 24));
  return { query: q.toString(), centre };
}

/** How many filters are on (drives the clear-all button and the badge). */
export function activeCount(f: Filters): number {
  let n = 0;
  if (f.when) n++;
  if (f.free) n++;
  if (f.students) n++;
  if (f.campus) n++;
  if (f.near) n++;
  if ((f.min != null && f.min > 0) || (f.max != null && f.max < PRICE_MAX)) n++;
  if (f.cat && f.cat !== "all") n++;
  if (f.city) n++;
  return n;
}

/** Free means R0, so a price range and Free cannot both be on. Turning one on turns the other off. */
export function toggle(f: Filters, key: "free" | "students" | "near"): Filters {
  const next = { ...f, [key]: !f[key] };
  if (key === "free" && next.free) {
    next.min = null;
    next.max = null;
  }
  return next;
}

export function setWhen(f: Filters, when: When): Filters {
  if (f.when === when) return { ...f, when: "", from: "", to: "" };
  return { ...f, when, from: when === "dates" ? f.from : "", to: when === "dates" ? f.to : "" };
}

export function setPrice(f: Filters, min: number | null, max: number | null): Filters {
  let lo = min, hi = max;
  if (lo != null && hi != null && lo > hi) [lo, hi] = [hi, lo];
  return { ...f, min: lo && lo > 0 ? lo : null, max: hi != null && hi < PRICE_MAX ? hi : null, free: false };
}

export function priceLabel(f: Filters): string {
  const lo = f.min ?? 0;
  const hi = f.max;
  if (!lo && hi == null) return "Any price";
  if (hi == null) return `R${lo}+`;
  return `R${lo} – R${hi}`;
}

export function resultLabel(total: number): string {
  if (total === 0) return "No events";
  return total === 1 ? "1 event" : `${total.toLocaleString("en-ZA")} events`;
}

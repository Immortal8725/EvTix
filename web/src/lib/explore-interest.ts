/**
 * Azantix Explore: interest + location ranking for the floating Explore grid.
 *
 * Interest signals (likes, Interested / Going, opened tiles, sends) are kept on this device only,
 * per signed-in account, or for the visitor when signed out. Nothing here is sent to the server.
 */

import { km } from "./nearby";
import { exactPosition, placeLabel, type Place } from "./public-discovery";

export type ExploreEventLike = {
  id: string;
  slug: string;
  title: string;
  startDateTime: string;
  endDateTime?: string | null;
  city?: string;
  venueName?: string;
  category?: string;
  organiserName?: string;
  lat?: number | null;
  lng?: number | null;
};

export type SignalKind = "like" | "interested" | "going" | "open" | "send" | "unlike";

/** How strongly each action says "I like this kind of event". */
export const SIGNAL_WEIGHT: Record<SignalKind, number> = {
  like: 3,
  interested: 2.5,
  going: 3.5,
  open: 1,
  send: 2,
  unlike: -3,
};

export type InterestProfile = {
  v: 1;
  categories: Record<string, number>;
  cities: Record<string, number>;
  venues: Record<string, number>;
  organisers: Record<string, number>;
  /** Per-event engagement, so an event you opened a lot is recognised. */
  events: Record<string, number>;
  liked: string[];
  interested: string[];
  going: string[];
  updatedAt: number;
};

export function emptyProfile(): InterestProfile {
  return { v: 1, categories: {}, cities: {}, venues: {}, organisers: {}, events: {}, liked: [], interested: [], going: [], updatedAt: 0 };
}

export function interestStorageKey(userId: string | null | undefined): string {
  return "azantix.explore-interest.local.v1:" + (userId || "guest");
}

export const LOCATION_STORAGE_KEY = "azantix.explore-location.local.v1";

function norm(value?: string | null): string {
  return placeLabel(value).toLocaleLowerCase("en-ZA");
}

function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

function cleanMap(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = num(v);
    if (k && n !== 0) out[k] = n;
  }
  return out;
}

function cleanList(raw: unknown): string[] {
  return Array.isArray(raw) ? [...new Set(raw.filter((x): x is string => typeof x === "string" && x.length > 0))] : [];
}

export function parseProfile(raw: string | null): InterestProfile {
  if (!raw) return emptyProfile();
  try {
    const data = JSON.parse(raw) as Partial<InterestProfile>;
    return {
      v: 1,
      categories: cleanMap(data.categories),
      cities: cleanMap(data.cities),
      venues: cleanMap(data.venues),
      organisers: cleanMap(data.organisers),
      events: cleanMap(data.events),
      liked: cleanList(data.liked),
      interested: cleanList(data.interested),
      going: cleanList(data.going),
      updatedAt: num(data.updatedAt),
    };
  } catch {
    return emptyProfile();
  }
}

/** Signals fade slowly (half-life about 3 weeks) so Explore follows what you like lately. */
export const HALF_LIFE_MS = 21 * 24 * 60 * 60 * 1000;

function decayFactor(profile: InterestProfile, now: number): number {
  if (!profile.updatedAt || now <= profile.updatedAt) return 1;
  return Math.pow(0.5, (now - profile.updatedAt) / HALF_LIFE_MS);
}

function bump(map: Record<string, number>, key: string, amount: number) {
  if (!key) return;
  const next = (map[key] || 0) + amount;
  if (Math.abs(next) < 0.01) delete map[key];
  else map[key] = Math.round(next * 1000) / 1000;
}

function toggleId(list: string[], id: string, on: boolean): string[] {
  const has = list.includes(id);
  if (on && !has) return [...list, id];
  if (!on && has) return list.filter((x) => x !== id);
  return list;
}

/** Returns a new profile with one signal applied (older signals decayed first). */
export function recordSignal<T extends ExploreEventLike>(
  profile: InterestProfile,
  event: T,
  kind: SignalKind,
  now = Date.now(),
): InterestProfile {
  const f = decayFactor(profile, now);
  const next: InterestProfile = {
    v: 1,
    categories: {},
    cities: {},
    venues: {},
    organisers: {},
    events: {},
    liked: [...profile.liked],
    interested: [...profile.interested],
    going: [...profile.going],
    updatedAt: now,
  };
  for (const key of ["categories", "cities", "venues", "organisers", "events"] as const) {
    for (const [k, v] of Object.entries(profile[key])) next[key][k] = v * f;
  }
  const w = SIGNAL_WEIGHT[kind];
  bump(next.categories, norm(event.category), w);
  bump(next.cities, norm(event.city), w * 0.6);
  bump(next.venues, norm(event.venueName), w * 0.5);
  bump(next.organisers, norm(event.organiserName), w * 0.8);
  bump(next.events, event.id, w);
  if (kind === "like") next.liked = toggleId(next.liked, event.id, true);
  if (kind === "unlike") next.liked = toggleId(next.liked, event.id, false);
  if (kind === "interested") next.interested = toggleId(next.interested, event.id, true);
  if (kind === "going") next.going = toggleId(next.going, event.id, true);
  return next;
}

/** Merge on-device likes / Going flags saved elsewhere (feed, event page) into the profile. */
export function withKnownFlags(profile: InterestProfile, liked: string[], going: string[]): InterestProfile {
  return {
    ...profile,
    liked: [...new Set([...profile.liked, ...liked])],
    going: [...new Set([...profile.going, ...going])],
  };
}

export function hasInterest(profile: InterestProfile): boolean {
  return (
    Object.keys(profile.categories).length > 0 ||
    Object.keys(profile.cities).length > 0 ||
    Object.keys(profile.venues).length > 0 ||
    Object.keys(profile.organisers).length > 0 ||
    profile.liked.length > 0 ||
    profile.going.length > 0
  );
}

// ---- Location ----

export type RadiusPreset = 40 | 50 | 100;
export const DEFAULT_RADIUS_KM: RadiusPreset = 40;
export const MIN_LOCAL_EVENTS = 6;

export const RADIUS_OPTIONS: { value: RadiusPreset | "all"; label: string }[] = [
  { value: 40, label: "My city" },
  { value: 50, label: "50 km" },
  { value: 100, label: "100 km" },
  { value: "all", label: "All SA" },
];

export const LOCATION_PRIVACY_NOTE =
  "We use your approximate location to show what's near you. It stays on your phone.";

export type ExploreLocation =
  | { mode: "all" }
  | { mode: "city"; city: string; radiusKm?: RadiusPreset }
  | { mode: "near"; lat: number; lng: number; city: string; radiusKm?: RadiusPreset; placeName?: string };

export const MAIN_CITIES = ["Johannesburg", "Pretoria", "Cape Town", "Durban"];

/** POPIA: round coordinates to ~2 decimal places (~1.1 km) before storing or sending. */
export function roundCoord(n: number): number {
  return Math.round(n * 100) / 100;
}

const CITY_ALIASES: Record<string, string> = {
  joburg: "johannesburg",
  jozi: "johannesburg",
  jhb: "johannesburg",
  tshwane: "pretoria",
  cpt: "cape town",
  capetown: "cape town",
  ethekwini: "durban",
  "port elizabeth": "gqeberha",
  nelspruit: "mbombela",
  witbank: "emalahleni",
  grahamstown: "makhanda",
};

const CITY_POINTS: Record<string, Place> = {
  johannesburg: { lat: -26.2041, lng: 28.0473 },
  pretoria: { lat: -25.7479, lng: 28.2293 },
  "cape town": { lat: -33.9249, lng: 18.4241 },
  durban: { lat: -29.8587, lng: 31.0218 },
  soweto: { lat: -26.2678, lng: 27.8585 },
  alexandra: { lat: -26.1036, lng: 28.0969 },
  sandton: { lat: -26.1076, lng: 28.0567 },
  centurion: { lat: -25.8603, lng: 28.1894 },
  midrand: { lat: -25.9992, lng: 28.1263 },
  randburg: { lat: -26.0936, lng: 28.0063 },
  roodepoort: { lat: -26.1625, lng: 27.8725 },
  benoni: { lat: -26.1885, lng: 28.3208 },
  boksburg: { lat: -26.2125, lng: 28.2625 },
  germiston: { lat: -26.2178, lng: 28.1672 },
  soshanguve: { lat: -25.5195, lng: 28.0993 },
  mamelodi: { lat: -25.7137, lng: 28.3564 },
  gqeberha: { lat: -33.9608, lng: 25.6022 },
  bloemfontein: { lat: -29.0852, lng: 26.1596 },
  "east london": { lat: -33.0153, lng: 27.9116 },
  polokwane: { lat: -23.9045, lng: 29.4689 },
  mbombela: { lat: -25.4753, lng: 30.9694 },
  rustenburg: { lat: -25.6672, lng: 27.2424 },
  kimberley: { lat: -28.7282, lng: 24.7499 },
  stellenbosch: { lat: -33.9321, lng: 18.8602 },
  pietermaritzburg: { lat: -29.6006, lng: 30.3794 },
  potchefstroom: { lat: -26.7145, lng: 27.097 },
  paarl: { lat: -33.7342, lng: 18.9621 },
  george: { lat: -33.963, lng: 22.4617 },
  emalahleni: { lat: -25.8728, lng: 29.2332 },
  makhanda: { lat: -33.31, lng: 26.52 },
  umhlanga: { lat: -29.7266, lng: 31.0848 },
};

function cityKey(city?: string | null): string {
  const k = norm(city);
  return CITY_ALIASES[k] ?? k;
}

function prettyCity(key: string): string {
  return key.replace(/(^|[\s-])\p{L}/gu, (m) => m.toLocaleUpperCase("en-ZA"));
}

/** Canonical display name for a known South African city (resolving aliases like Joburg -> Johannesburg), or null. */
export function canonicalCity(city?: string | null): string | null {
  const k = cityKey(city);
  if (!k || !CITY_POINTS[k]) return null;
  const main = MAIN_CITIES.find((c) => norm(c) === k);
  return main ?? prettyCity(k);
}

export function cityPoint(city?: string | null): Place | null {
  return CITY_POINTS[cityKey(city)] ?? null;
}

/** City switcher pills: All SA mains first, then any other city in the live list. */
export function cityPills(events: { city?: string }[]): string[] {
  const seen = new Map<string, string>();
  for (const c of MAIN_CITIES) seen.set(norm(c), c);
  const extra: string[] = [];
  for (const e of events) {
    const label = placeLabel(e.city);
    const k = norm(label);
    if (!k || seen.has(k)) continue;
    const pretty = label === label.toLocaleLowerCase("en-ZA") ? prettyCity(label) : label;
    seen.set(k, pretty);
    extra.push(pretty);
  }
  extra.sort((a, b) => a.localeCompare(b, "en-ZA"));
  return [...MAIN_CITIES, ...extra];
}

/** Nearest known South African city to a GPS point, preferring cities that have events listed. */
export function nearestCity(point: Place, events: { city?: string; lat?: number | null; lng?: number | null }[] = []): string {
  const candidates = new Map<string, { label: string; point: Place }>();
  for (const c of MAIN_CITIES) candidates.set(norm(c), { label: c, point: CITY_POINTS[norm(c)] });
  for (const [k, p] of Object.entries(CITY_POINTS)) {
    if (!candidates.has(k)) candidates.set(k, { label: prettyCity(k), point: p });
  }
  // Cities in the live list: use the average of their pinned events when there is one.
  const sums = new Map<string, { label: string; lat: number; lng: number; n: number }>();
  for (const e of events) {
    const label = canonicalCity(e.city) ?? placeLabel(e.city);
    const k = cityKey(label);
    if (!k) continue;
    const p = exactPosition(e);
    if (p) {
      const s = sums.get(k) ?? { label, lat: 0, lng: 0, n: 0 };
      s.lat += p.lat;
      s.lng += p.lng;
      s.n++;
      sums.set(k, s);
    } else if (!candidates.has(k)) {
      continue;
    }
  }
  for (const [k, s] of sums) candidates.set(k, { label: s.label, point: { lat: s.lat / s.n, lng: s.lng / s.n } });
  let best: { label: string; d: number } | null = null;
  for (const c of candidates.values()) {
    const d = km(point.lat, point.lng, c.point.lat, c.point.lng);
    if (!best || d < best.d) best = { label: c.label, d };
  }
  return best?.label ?? "Pretoria";
}

function validRadius(v: unknown): RadiusPreset | undefined {
  return v === 40 || v === 50 || v === 100 ? v : undefined;
}

/** Parse an explicit user location saved in localStorage, or null when the user has not chosen one yet. */
export function parseStoredLocation(raw: string | null): ExploreLocation | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<ExploreLocation> & { lat?: number; lng?: number; city?: string; radiusKm?: unknown };
    if (d.mode === "all") return { mode: "all" };
    const r = validRadius(d.radiusKm);
    if (d.mode === "city" && typeof d.city === "string" && d.city.trim()) {
      return r != null ? { mode: "city", city: placeLabel(d.city), radiusKm: r } : { mode: "city", city: placeLabel(d.city) };
    }
    if (d.mode === "near" && typeof d.lat === "number" && typeof d.lng === "number" && Number.isFinite(d.lat) && Number.isFinite(d.lng)) {
      const lat = roundCoord(d.lat);
      const lng = roundCoord(d.lng);
      const city = placeLabel(d.city) || nearestCity({ lat, lng });
      const cached = (d as { placeName?: unknown }).placeName;
      const place = typeof cached === "string" && cached.trim() ? { placeName: placeLabel(cached).slice(0, 80) } : {};
      return r != null ? { mode: "near", lat, lng, city, radiusKm: r, ...place } : { mode: "near", lat, lng, city, ...place };
    }
  } catch {
    /* fall through */
  }
  return null;
}

export function readStoredLocation(): ExploreLocation | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return parseStoredLocation(localStorage.getItem(LOCATION_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveStoredLocation(loc: ExploreLocation): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(loc));
  } catch {
    /* storage unavailable */
  }
}

export function parseLocation(raw: string | null): ExploreLocation {
  return parseStoredLocation(raw) ?? { mode: "all" };
}

/** Explicit user choice in localStorage beats the IP guess; otherwise open on the IP city at 40 km. */
export function resolveInitialLocation(
  storedRaw: string | null,
  ipCity: { city: string; lat: number; lng: number } | null | undefined,
): ExploreLocation {
  const saved = parseStoredLocation(storedRaw);
  if (saved) return saved;
  if (ipCity?.city) return { mode: "city", city: ipCity.city, radiusKm: DEFAULT_RADIUS_KM };
  return { mode: "all" };
}

export function effectiveRadius(loc: ExploreLocation): RadiusPreset | null {
  if (loc.mode === "all") return null;
  return loc.radiusKm ?? DEFAULT_RADIUS_KM;
}

export function locationCentre(loc: ExploreLocation): Place | null {
  if (loc.mode === "near") return { lat: roundCoord(loc.lat), lng: roundCoord(loc.lng) };
  if (loc.mode === "city") {
    const pt = cityPoint(loc.city);
    return pt ? { lat: roundCoord(pt.lat), lng: roundCoord(pt.lng) } : null;
  }
  return null;
}

export function displayPlace(loc: Exclude<ExploreLocation, { mode: "all" }>): string {
  return (loc.mode === "near" && loc.placeName) || loc.city;
}

export function locationLabel(loc: ExploreLocation): string {
  if (loc.mode === "near") return "Near me · " + displayPlace(loc);
  if (loc.mode === "city") return loc.city;
  return "All SA";
}

/** Build the server-side /api/v1/events query string for a location & radius (POPIA: rounded coords). */
export function eventsGeoQuery(
  loc: ExploreLocation,
  opts: { includeNearby?: boolean; minResults?: number } = {},
): string {
  if (loc.mode === "all") return "";
  const q = new URLSearchParams();
  const radius = effectiveRadius(loc) ?? DEFAULT_RADIUS_KM;
  const centre = locationCentre(loc);
  if (centre) {
    q.set("lat", centre.lat.toFixed(2));
    q.set("lng", centre.lng.toFixed(2));
    q.set("radiusKm", String(radius));
  }
  if (loc.city) q.set("city", loc.city);
  if (opts.includeNearby !== false && centre) q.set("includeNearby", "true");
  if (opts.minResults != null && centre) q.set("minResults", String(opts.minResults));
  return q.toString();
}

/** Client-side fallback partition matching the server's radius + city-name fallback rules. */
export function partitionByLocation<T extends ExploreEventLike>(
  events: T[],
  loc: ExploreLocation,
  minLocal = MIN_LOCAL_EVENTS,
): { local: T[]; nearby: T[]; isFiltered: boolean; radiusKm: RadiusPreset | null } {
  if (loc.mode === "all") return { local: events, nearby: [], isFiltered: false, radiusKm: null };
  const radius = effectiveRadius(loc) ?? DEFAULT_RADIUS_KM;
  const centre = locationCentre(loc);
  const targetKey = cityKey(loc.city);
  const local: T[] = [];
  const outside: { event: T; d: number }[] = [];
  for (const e of events) {
    const exact = exactPosition(e);
    const pt = exact ?? cityPoint(e.city);
    if (centre && pt) {
      const d = km(centre.lat, centre.lng, pt.lat, pt.lng);
      if (d <= radius) local.push(e);
      else outside.push({ event: e, d });
    } else if (targetKey && cityKey(e.city) === targetKey) {
      local.push(e);
    } else if (centre) {
      outside.push({ event: e, d: Number.POSITIVE_INFINITY });
    }
  }
  outside.sort((a, b) => a.d - b.d);
  const nearby = local.length < minLocal ? outside.filter((x) => Number.isFinite(x.d)).map((x) => x.event) : [];
  return { local, nearby, isFiltered: true, radiusKm: radius };
}

/** Where an event is: its own pin when valid, otherwise its city centre when we know it. */
export function eventPoint(e: ExploreEventLike): { point: Place; exact: boolean } | null {
  const exact = exactPosition(e);
  if (exact) return { point: exact, exact: true };
  const c = cityPoint(e.city);
  return c ? { point: c, exact: false } : null;
}

export type LocationMatch = { boost: number; distanceKm: number | null; pill: string | null };

const LOCATION_BOOST = 6;

export function locationMatch(e: ExploreEventLike, loc: ExploreLocation): LocationMatch {
  if (loc.mode === "all") return { boost: 0, distanceKm: null, pill: null };
  if (loc.mode === "city") {
    if (norm(e.city) === norm(loc.city)) return { boost: LOCATION_BOOST, distanceKm: null, pill: "In " + loc.city };
    const c = cityPoint(loc.city);
    const p = eventPoint(e);
    if (c && p) {
      const d = km(c.lat, c.lng, p.point.lat, p.point.lng);
      return { boost: LOCATION_BOOST * 0.5 * Math.exp(-d / 80) - Math.min(2, d / 300), distanceKm: d, pill: null };
    }
    return { boost: -1, distanceKm: null, pill: null };
  }
  const here = { lat: loc.lat, lng: loc.lng };
  const p = eventPoint(e);
  const sameCity = norm(e.city) === norm(loc.city);
  if (!p) return { boost: sameCity ? LOCATION_BOOST * 0.8 : -1, distanceKm: null, pill: sameCity ? "Near you · " + e.city : null };
  const d = km(here.lat, here.lng, p.point.lat, p.point.lng);
  const boost = LOCATION_BOOST * Math.exp(-d / 60) + (sameCity ? 1 : 0) - Math.min(1.5, d / 400);
  const near = d <= 50 || sameCity;
  const pill = near ? "Near you · " + (placeLabel(e.city) || loc.city) + (p.exact && d >= 1 ? " · " + Math.round(d) + " km" : "") : null;
  return { boost, distanceKm: d, pill };
}

// ---- Ranking ----

export type RankedEvent<T extends ExploreEventLike> = {
  event: T;
  score: number;
  interest: number;
  past: boolean;
  pill: string | null;
  distanceKm: number | null;
  recommended: boolean;
};

const DAY = 24 * 60 * 60 * 1000;

export function isPast(e: ExploreEventLike, now: number): boolean {
  const end = Date.parse(e.endDateTime || "");
  const start = Date.parse(e.startDateTime);
  if (Number.isFinite(end)) return end < now;
  // Without an end time, an event counts as past once its start day is over (about 6 hours after start).
  return Number.isFinite(start) ? start + 6 * 60 * 60 * 1000 < now : false;
}

function freshness(e: ExploreEventLike, now: number): number {
  const start = Date.parse(e.startDateTime);
  if (!Number.isFinite(start)) return 0;
  const days = Math.max(0, (start - now) / DAY);
  return 1.2 / (1 + days / 21);
}

/** Small deterministic value in [0, 1) from a string and a seed. */
export function seededUnit(id: string, seed: number): number {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** How much the gentle rotation may shuffle scores, so recommended picks slowly trade places. */
export const ROTATION_JITTER = 0.9;

export function interestAffinity<T extends ExploreEventLike>(e: T, profile: InterestProfile, now: number): number {
  const f = decayFactor(profile, now);
  const get = (m: Record<string, number>, k: string) => (k ? (m[k] || 0) * f : 0);
  let a =
    get(profile.categories, norm(e.category)) * 1.0 +
    get(profile.cities, norm(e.city)) * 0.35 +
    get(profile.venues, norm(e.venueName)) * 0.4 +
    get(profile.organisers, norm(e.organiserName)) * 0.6 +
    get(profile.events, e.id) * 0.15;
  if (profile.liked.includes(e.id)) a += 1.5;
  if (profile.interested.includes(e.id)) a += 1;
  if (profile.going.includes(e.id)) a += 1.5;
  // Squash so one obsession cannot bury everything else.
  return a > 0 ? 4 * (1 - Math.exp(-a / 4)) * 1.6 : a;
}

export function rankExplore<T extends ExploreEventLike>(
  events: T[],
  profile: InterestProfile,
  loc: ExploreLocation,
  now: number,
  rotationSeed = 0,
): RankedEvent<T>[] {
  const ranked = events.map((event, index) => {
    const past = isPast(event, now);
    const interest = interestAffinity(event, profile, now);
    const lm = locationMatch(event, loc);
    const jitter = rotationSeed ? (seededUnit(event.id, rotationSeed) - 0.5) * 2 * ROTATION_JITTER : 0;
    const score = interest + lm.boost + freshness(event, now) + jitter - index * 0.0001 - (past ? 1000 : 0);
    return {
      event,
      score,
      interest,
      past,
      pill: lm.pill,
      distanceKm: lm.distanceKm,
      recommended: interest > 0.05 || (!!lm.pill && loc.mode !== "all"),
    };
  });
  return ranked.sort((a, b) => b.score - a.score);
}

/** Move a few recommended picks from further down towards the top, keeping the list alive. */
export function promotePicks<T>(order: T[], seed: number, count = 2, window = 18): T[] {
  if (order.length < 4 || seed === 0) return order;
  const next = [...order];
  const span = Math.min(window, next.length);
  for (let n = 0; n < count; n++) {
    const from = 3 + Math.floor(seededUnit("from" + n, seed) * Math.max(1, span - 3));
    const to = Math.floor(seededUnit("to" + n, seed) * 3);
    if (from >= next.length || from <= to) continue;
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
  }
  return next;
}

export type PostScope = "local" | "everywhere";
export const POST_SCOPE_STORAGE_KEY = "azantix.home-post-scope.local.v1";

export function readPostScope(): PostScope {
  try {
    if (typeof localStorage === "undefined") return "local";
    return localStorage.getItem(POST_SCOPE_STORAGE_KEY) === "everywhere" ? "everywhere" : "local";
  } catch {
    return "local";
  }
}

export function savePostScope(scope: PostScope): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(POST_SCOPE_STORAGE_KEY, scope);
  } catch {
    /* ignore */
  }
}

/** Filter city-level social posts using the exact same radius rules as Explore and Home events. */
export function filterPostsByLocation<T extends { city?: string | null }>(posts: T[], loc: ExploreLocation): T[] {
  if (loc.mode === "all") return posts;
  const radius = effectiveRadius(loc) ?? DEFAULT_RADIUS_KM;
  const centre = locationCentre(loc);
  const targetKey = cityKey(loc.city);
  return posts.filter((p) => {
    const postCity = placeLabel(p.city);
    if (!postCity) return false;
    const pt = cityPoint(postCity);
    if (centre && pt) return km(centre.lat, centre.lng, pt.lat, pt.lng) <= radius;
    return !!targetKey && cityKey(postCity) === targetKey;
  });
}

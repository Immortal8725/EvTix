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

export type ExploreLocation =
  | { mode: "all" }
  | { mode: "city"; city: string }
  | { mode: "near"; lat: number; lng: number; city: string };

export const MAIN_CITIES = ["Johannesburg", "Pretoria", "Cape Town", "Durban"];

const CITY_POINTS: Record<string, Place> = {
  johannesburg: { lat: -26.2041, lng: 28.0473 },
  joburg: { lat: -26.2041, lng: 28.0473 },
  pretoria: { lat: -25.7479, lng: 28.2293 },
  tshwane: { lat: -25.7479, lng: 28.2293 },
  "cape town": { lat: -33.9249, lng: 18.4241 },
  durban: { lat: -29.8587, lng: 31.0218 },
  soweto: { lat: -26.2678, lng: 27.8585 },
  alexandra: { lat: -26.1036, lng: 28.0969 },
  gqeberha: { lat: -33.9608, lng: 25.6022 },
  "port elizabeth": { lat: -33.9608, lng: 25.6022 },
  bloemfontein: { lat: -29.0852, lng: 26.1596 },
  "east london": { lat: -33.0153, lng: 27.9116 },
  polokwane: { lat: -23.9045, lng: 29.4689 },
  nelspruit: { lat: -25.4753, lng: 30.9694 },
  mbombela: { lat: -25.4753, lng: 30.9694 },
  rustenburg: { lat: -25.6672, lng: 27.2424 },
  kimberley: { lat: -28.7282, lng: 24.7499 },
  stellenbosch: { lat: -33.9321, lng: 18.8602 },
  centurion: { lat: -25.8603, lng: 28.1894 },
  "pietermaritzburg": { lat: -29.6006, lng: 30.3794 },
};

export function cityPoint(city?: string | null): Place | null {
  return CITY_POINTS[norm(city)] ?? null;
}

/** City switcher pills: All SA, the four main cities, then any other city in the live list. */
export function cityPills(events: { city?: string }[]): string[] {
  const seen = new Map<string, string>();
  for (const c of MAIN_CITIES) seen.set(norm(c), c);
  const extra: string[] = [];
  for (const e of events) {
    const label = placeLabel(e.city);
    const k = norm(label);
    if (!k || seen.has(k)) continue;
    const pretty = label === label.toLocaleLowerCase("en-ZA") ? label.replace(/(^|[\s-])\p{L}/gu, (m) => m.toLocaleUpperCase("en-ZA")) : label;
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
  for (const [k, p] of Object.entries(CITY_POINTS)) if (!candidates.has(k)) candidates.set(k, { label: placeLabel(k).replace(/\b\w/g, (m) => m.toUpperCase()), point: p });
  // Cities in the live list: use the average of their pinned events when there is one.
  const sums = new Map<string, { label: string; lat: number; lng: number; n: number }>();
  for (const e of events) {
    const label = placeLabel(e.city);
    const k = norm(label);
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

export function parseLocation(raw: string | null): ExploreLocation {
  if (!raw) return { mode: "all" };
  try {
    const d = JSON.parse(raw) as Partial<ExploreLocation> & { lat?: number; lng?: number; city?: string };
    if (d.mode === "city" && typeof d.city === "string" && d.city.trim()) return { mode: "city", city: placeLabel(d.city) };
    if (d.mode === "near" && typeof d.lat === "number" && typeof d.lng === "number" && Number.isFinite(d.lat) && Number.isFinite(d.lng)) {
      return { mode: "near", lat: d.lat, lng: d.lng, city: placeLabel(d.city) || nearestCity({ lat: d.lat, lng: d.lng }) };
    }
  } catch {
    /* fall through */
  }
  return { mode: "all" };
}

export function locationLabel(loc: ExploreLocation): string {
  if (loc.mode === "near") return "Near me · " + loc.city;
  if (loc.mode === "city") return loc.city;
  return "All SA";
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

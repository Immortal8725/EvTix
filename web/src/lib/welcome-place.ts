/**
 * Place names for the welcome banner. Only rounded coordinates are sent to the reverse-geocoder;
 * the resulting name is cached on this device together with the chosen location.
 */
import {
  DEFAULT_RADIUS_KM,
  nearestCity,
  roundCoord,
  type ExploreLocation,
  type RadiusPreset,
} from "./explore-interest";

export type Point = { lat: number; lng: number };
export type NearLocation = Extract<ExploreLocation, { mode: "near" }>;

export const LOCATION_DENIED_KEY = "azantix.location-denied.local.v1";
export const WELCOME_DISMISSED_KEY = "azantix.welcome-dismissed.session.v1";

type Obj = Record<string, unknown>;
function obj(v: unknown): Obj | null {
  return v != null && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null;
}

export function roundedPoint(lat: unknown, lng: unknown): Point | null {
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat: roundCoord(lat), lng: roundCoord(lng) };
}

export function cleanPlaceName(v: unknown): string | null {
  if (typeof v !== "string") return null;
  let s = v.trim().replace(/\s+/g, " ");
  if (!s || s.length > 80) return null;
  // Administrative wards are not useful welcome names (OpenStreetMap often returns them as "suburb").
  if (/^(.*\s)?ward\s+\d+$/i.test(s) || /^\d+$/.test(s)) return null;
  // Google Plus Codes.
  if (/^[23456789CFGHJMPQRVWX]{4,}\+[23456789CFGHJMPQRVWX]{2,}$/i.test(s)) return null;
  s = s.replace(/\s+(local|metropolitan|district)\s+municipality$/i, "").replace(/^city of\s+/i, "").trim();
  return s || null;
}

function first(values: unknown[]): string | null {
  for (const v of values) {
    const name = cleanPlaceName(v);
    if (name) return name;
  }
  return null;
}

/** OpenStreetMap Nominatim: suburb / neighbourhood, then village / town / locality, then city. */
export function pickNominatimPlace(data: unknown): string | null {
  const d = obj(data);
  if (!d) return null;
  const a = obj(d.address) ?? {};
  const own = (types: string[]) => (typeof d.addresstype === "string" && types.includes(d.addresstype) ? d.name : null);
  const suburbs = ["suburb", "neighbourhood", "quarter"];
  const towns = ["village", "locality", "town", "hamlet", "city_district"];
  return first([
    ...suburbs.map((k) => a[k]), own(suburbs),
    ...towns.map((k) => a[k]), own(towns),
    a.city, own(["city"]), a.municipality,
  ]);
}

/** Google Geocoding: sublocality, then locality / town, then city, across the returned results. */
export function pickGooglePlace(data: unknown): string | null {
  const d = obj(data);
  if (!d || !Array.isArray(d.results)) return null;
  const components: Obj[] = [];
  for (const r of d.results) {
    const cs = obj(r)?.address_components;
    if (Array.isArray(cs)) for (const c of cs) {
      const o = obj(c);
      if (o) components.push(o);
    }
  }
  const pick = (type: string): unknown[] =>
    components.filter((c) => Array.isArray(c.types) && c.types.includes(type)).map((c) => c.long_name);
  const order = [
    "sublocality_level_1", "sublocality", "sublocality_level_2", "neighborhood",
    "locality", "postal_town", "administrative_area_level_3", "administrative_area_level_2",
  ];
  for (const t of order) {
    const name = first(pick(t));
    if (name) return name;
  }
  return null;
}

/** Only follow GPS silently on load when the visitor has not explicitly chosen another city or All SA. */
export function shouldAutoUseGps(saved: ExploreLocation | null): boolean {
  return saved == null || saved.mode === "near";
}

export function gpsLocation(
  point: Point,
  radiusKm: RadiusPreset | null | undefined,
  cached: ExploreLocation | null,
  events: { city?: string; lat?: number | null; lng?: number | null }[] = [],
): NearLocation {
  const p = { lat: roundCoord(point.lat), lng: roundCoord(point.lng) };
  const radius = radiusKm ?? DEFAULT_RADIUS_KM;
  if (cached?.mode === "near" && cached.lat === p.lat && cached.lng === p.lng && cached.placeName) {
    return { mode: "near", ...p, city: cached.city, radiusKm: radius, placeName: cached.placeName };
  }
  return { mode: "near", ...p, city: nearestCity(p, events), radiusKm: radius };
}

export function withPlaceName(loc: ExploreLocation, point: Point, name: string | null): ExploreLocation {
  const clean = cleanPlaceName(name);
  if (!clean || loc.mode !== "near" || loc.lat !== point.lat || loc.lng !== point.lng) return loc;
  // Keep the nearest known city for city-name fallback matching; use the suburb only for display.
  return { ...loc, placeName: clean };
}

export type Welcome = { title: string; offerGps: boolean } | null;

/** All SA hides the banner. */
export function welcomeFor(loc: ExploreLocation, opts: { denied?: boolean; pending?: boolean } = {}): Welcome {
  if (loc.mode === "all") return null;
  if (loc.mode === "near") {
    return {
      title: loc.placeName ? "Welcome to " + loc.placeName : opts.pending ? "Welcome" : "Welcome to " + loc.city,
      offerGps: false,
    };
  }
  return { title: "Welcome to " + loc.city, offerGps: !opts.denied };
}

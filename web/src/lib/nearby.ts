/** Session map rules. A live position stays in memory for this view. It is not stored. */

export const RADIUS_KM = 25;

const ACTIVITIES = ["soccer", "drama", "singing", "dance", "debate", "choir"];

export type MapEvent = {
  slug: string;
  title: string;
  city: string;
  lat: number | null;
  lng: number | null;
  campusOnly: boolean;
  campus: string;
  activity: string;
  free: boolean;
  admission: "free" | "paid" | "free-and-paid";
  venueName: string;
};

export function keepsTrail() {
  return false;
}

export function notifiesFromLivePosition() {
  return false;
}

/** One event still glows. Each interested person makes that spot warmer. The value is a count. */
export function heatWeight(interested: number) {
  return 1 + Math.max(0, interested || 0);
}

export function namesPeople() {
  return false;
}

export function knownActivity(activity: string) {
  return ACTIVITIES.includes(activity.trim().toLowerCase());
}

export function sameCity(left?: string | null, right?: string | null) {
  if (!left || !right) return false;
  const a = left.trim();
  const b = right.trim();
  return a.length > 0 && a.toLowerCase() === b.toLowerCase();
}

export function activityMatches(eventActivity: string, affiliations: string) {
  if (!knownActivity(eventActivity) || !affiliations.trim()) return false;
  const wanted = eventActivity.trim().toLowerCase();
  return affiliations.split(",").some((part) => part.trim().toLowerCase() === wanted);
}

export function campusVisible(campusOnly: boolean, campus: string, verified: boolean, viewerCampus: string) {
  if (!campusOnly) return true;
  return verified && campus.trim().toLowerCase() === viewerCampus.trim().toLowerCase() && campus.trim().length > 0;
}

export function showEvent(event: MapEvent, verified: boolean, viewerCampus: string, affiliations: string) {
  if (!campusVisible(event.campusOnly, event.campus, verified, viewerCampus)) return false;
  if (!event.campusOnly) return true;
  if (!event.activity.trim()) return true;
  return activityMatches(event.activity, affiliations);
}

export function km(lat1: number, lng1: number, lat2: number, lng2: number) {
  const r = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function pins(
  hereLat: number | null,
  hereLng: number | null,
  savedCity: string,
  verified: boolean,
  viewerCampus: string,
  affiliations: string,
  events: MapEvent[],
) {
  const here = hereLat != null && hereLng != null;
  return events.filter((event) => {
    if (event.lat == null || event.lng == null) return false;
    if (!showEvent(event, verified, viewerCampus, affiliations)) return false;
    if (here) return km(hereLat, hereLng, event.lat, event.lng) <= RADIUS_KM;
    return sameCity(savedCity, event.city);
  });
}

export function cityCenter(city?: string | null): [number, number] {
  switch ((city || "").trim().toLowerCase()) {
    case "cape town":
      return [-33.9249, 18.4241];
    case "durban":
      return [-29.8587, 31.0218];
    case "soweto":
      return [-26.2678, 27.8585];
    case "pretoria":
      return [-25.7479, 28.2293];
    case "lagos":
      return [6.5244, 3.3792];
    case "nairobi":
      return [-1.2921, 36.8219];
    case "alexandra":
      return [-26.1036, 28.0969];
    default:
      return [-26.2041, 28.0473];
  }
}

/** One venue point. A new pin replaces the old one. A street address does not invent a point. */
export function placePin(lat: number, lng: number): [number, number] {
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new Error("Pin is out of range");
  }
  return [lat, lng];
}

export function fromPlace(text?: string | null): [number, number] | null {
  if (!text || !text.trim()) return null;
  let raw = text;
  try {
    raw = decodeURIComponent(text);
  } catch {
    raw = text;
  }
  const at = /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/.exec(raw);
  if (at) return placePin(Number(at[1]), Number(at[2]));
  const query = /[?&]q=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/.exec(raw);
  if (query) return placePin(Number(query[1]), Number(query[2]));
  return null;
}

// ---- Radius filter (5/10/25/50 km or any) ----

export const RADII: (number | null)[] = [5, 10, 25, 50, null];
export const PRETORIA: [number, number] = [-25.7479, 28.2293];
const KNOWN = ["cape town", "durban", "soweto", "pretoria", "alexandra", "johannesburg", "joburg"];

export function radiusLabel(r: number | null) {
  return r == null ? "Any distance" : `${r} km`;
}

/** Centre: live position (this visit only), else the chosen SA city, else Pretoria. */
export function radiusCentre(here: { lat: number; lng: number } | null, city?: string | null): [number, number] {
  if (here) return [here.lat, here.lng];
  const c = (city || "").trim().toLowerCase();
  if (c === "johannesburg" || c === "joburg") return cityCenter("johannesburg");
  if (KNOWN.includes(c)) return cityCenter(c);
  return PRETORIA;
}

/** Keeps events with coordinates inside the radius, nearest first, with distanceKm rounded to 0.1. */
export function withinRadius<T extends { lat?: number | null; lng?: number | null }>(
  events: T[],
  centre: [number, number],
  radiusKm: number | null,
): (T & { distanceKm?: number })[] {
  if (radiusKm == null) return events;
  return events
    .filter((e) => e.lat != null && e.lng != null)
    .map((e) => ({ ...e, distanceKm: Math.round(km(centre[0], centre[1], Number(e.lat), Number(e.lng)) * 10) / 10 }))
    .filter((e) => e.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

export function distanceLabel(d?: number | null) {
  if (d == null) return "";
  return d < 1 ? "Under 1 km away" : `${d.toFixed(1)} km away`;
}

export function radiusQuery(centre: [number, number], radiusKm: number) {
  return `lat=${centre[0].toFixed(4)}&lng=${centre[1].toFixed(4)}&radiusKm=${radiusKm}`;
}

// ---- All locations: every upcoming published event, whole country ----

/** One upcoming event as the map API returns it. Interest is a count, never a list of people. */
export type MapSpot = {
  id?: string;
  slug: string;
  title: string;
  city: string;
  venueName: string;
  startDateTime?: string;
  category?: string;
  listingType?: string;
  activity?: string;
  campusOnly?: boolean;
  campus?: string;
  admission?: "free" | "paid" | "free-and-paid" | "external";
  interested?: boolean;
  /** exact = organiser pin or venue lookup. city = the city centre, used for the heat layer only. */
  precision: "exact" | "city";
  lat: number;
  lng: number;
  interestedCount: number;
};

export type MapCity = { city: string; count: number; exact: number; approximate: number; lat: number | null; lng: number | null };

export type MapPayload = {
  spots: MapSpot[];
  cities: MapCity[];
  total: number;
  exact: number;
  approximate: number;
  unmapped: number;
};

/** The whole of South Africa, for the "All locations" view. */
export const SA_BOUNDS: [[number, number], [number, number]] = [
  [-34.9, 16.4],
  [-22.1, 33.0],
];
export const SA_CENTRE: [number, number] = [-28.9, 24.7];

/** Below this zoom the map shows one bubble per city instead of every venue pin. */
export const CITY_ZOOM = 9;

export type Scope = "all" | "city" | "here";

export function isExact(spot: { precision: string }) {
  return spot.precision === "exact";
}

/** Campus-only events follow the same rules as the old nearby map. */
export function spotVisible(spot: MapSpot, verified: boolean, viewerCampus: string, affiliations: string) {
  return showEvent(
    {
      slug: spot.slug,
      title: spot.title,
      city: spot.city,
      lat: spot.lat,
      lng: spot.lng,
      campusOnly: !!spot.campusOnly,
      campus: spot.campus || "",
      activity: spot.activity || "",
      free: spot.admission === "free",
      admission: spot.admission === "free" || spot.admission === "free-and-paid" ? spot.admission : "paid",
      venueName: spot.venueName,
    },
    verified,
    viewerCampus,
    affiliations,
  );
}

/**
 * Which events the map shows. all = the whole country. city = one city (optionally within a distance of its centre).
 * here = within a distance of this visit's live position (25 km unless a distance is chosen).
 */
export function scopeSpots(
  spots: MapSpot[],
  scope: Scope,
  opts: { city?: string; cityCentre?: [number, number] | null; here?: { lat: number; lng: number } | null; radiusKm?: number | null } = {},
): (MapSpot & { distanceKm?: number })[] {
  if (scope === "here" && opts.here) {
    return withinRadius(spots, [opts.here.lat, opts.here.lng], opts.radiusKm ?? RADIUS_KM);
  }
  if (scope === "city" && opts.city && opts.city.trim()) {
    const inCity = spots.filter((s) => sameCity(s.city, opts.city));
    if (opts.radiusKm == null) return inCity;
    return withinRadius(inCity, opts.cityCentre ?? radiusCentre(null, opts.city), opts.radiusKm);
  }
  return spots;
}

/** Heat for every spot, exact or city-centre. Weight grows with the interest count. */
export function heatSpotsOf(spots: MapSpot[]) {
  return spots.map((s) => ({ lat: s.lat, lng: s.lng, weight: heatWeight(s.interestedCount) }));
}

export type PinGroup = {
  key: string;
  lat: number;
  lng: number;
  title: string;
  venueName: string;
  slugs: string[];
  events: number;
  interested: number;
};

/** One pin per venue point. Only exact points get a pin; city-centre points stay on the heat layer. */
export function groupPins(spots: MapSpot[]): PinGroup[] {
  const groups = new Map<string, PinGroup>();
  for (const s of spots) {
    if (!isExact(s)) continue;
    const key = `${s.lat.toFixed(4)},${s.lng.toFixed(4)}`;
    const g = groups.get(key);
    if (g) {
      g.slugs.push(s.slug);
      g.events += 1;
      g.interested += s.interestedCount || 0;
    } else {
      groups.set(key, { key, lat: s.lat, lng: s.lng, title: s.title, venueName: s.venueName, slugs: [s.slug], events: 1, interested: s.interestedCount || 0 });
    }
  }
  return [...groups.values()];
}

export type CityBubble = { city: string; lat: number; lng: number; count: number; interested: number };

/** One bubble per city for the zoomed-out country view. Uses the city centre, else the middle of its pins. */
export function cityBubbles(spots: MapSpot[], cities: MapCity[]): CityBubble[] {
  const out = new Map<string, CityBubble & { sumLat: number; sumLng: number }>();
  for (const s of spots) {
    const key = s.city.trim().toLowerCase();
    if (!key) continue;
    const o = out.get(key) || { city: s.city.trim(), lat: 0, lng: 0, count: 0, interested: 0, sumLat: 0, sumLng: 0 };
    o.count += 1;
    o.interested += s.interestedCount || 0;
    o.sumLat += s.lat;
    o.sumLng += s.lng;
    out.set(key, o);
  }
  return [...out.values()].map((o) => {
    const known = cities.find((c) => c.city.trim().toLowerCase() === o.city.toLowerCase() && c.lat != null && c.lng != null);
    return {
      city: o.city,
      lat: known ? (known.lat as number) : o.sumLat / o.count,
      lng: known ? (known.lng as number) : o.sumLng / o.count,
      count: o.count,
      interested: o.interested,
    };
  });
}

/** Plain-language placement note for the list under the map (South African English). */
export function placeNote(spot: Pick<MapSpot, "precision">) {
  return isExact(spot) ? "" : "Shown at the city centre on the heat layer. The exact venue is not on the map yet.";
}

/** "292 upcoming events in 3 cities. 120 at the venue, 160 at the city centre (heat only), 12 not placed." */
export function coverageLine(p: Pick<MapPayload, "total" | "exact" | "approximate" | "unmapped">, cityCount: number) {
  const bits = [`${p.exact} at the venue`, `${p.approximate} at the city centre (heat only)`];
  if (p.unmapped) bits.push(`${p.unmapped} not placed`);
  return `${p.total} upcoming event${p.total === 1 ? "" : "s"} in ${cityCount} ${cityCount === 1 ? "city" : "cities"}. ${bits.join(", ")}.`;
}

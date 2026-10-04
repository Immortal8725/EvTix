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

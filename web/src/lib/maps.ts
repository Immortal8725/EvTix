/**
 * Google Maps GPS helpers for Azantix. No API key needed: these are Google's official
 * universal links, which open the Google Maps app on Android and iPhone and the website on desktop.
 */

export type LatLng = { lat: number; lng: number };

export type MapTarget = {
  latitude?: number | string | null;
  longitude?: number | string | null;
  mapsUrl?: string | null;
  venue?: string | null;
  city?: string | null;
};

function toNum(v: number | string | null | undefined): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).trim());
  return Number.isFinite(n) ? n : null;
}

export function isValidLatLng(lat: number | string | null | undefined, lng: number | string | null | undefined): boolean {
  const a = toNum(lat);
  const b = toNum(lng);
  return a != null && b != null && a >= -90 && a <= 90 && b >= -180 && b <= 180;
}

function pair(latRaw: string, lngRaw: string): LatLng | null {
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

const NUM = "(-?\\d{1,3}(?:\\.\\d+)?)";
const SEP = "(?:\\s*,\\s*|\\s*%2C\\s*)";

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/**
 * Pulls { lat, lng } out of a pasted Google Maps link or plain "lat, lng" coordinates.
 * Understands @lat,lng · ?q= · ?query= · destination= · !3d<lat>!4d<lng> · ll= and plain coordinates.
 * Returns null when nothing valid is found.
 */
export function parseGoogleMapsInput(input: string | null | undefined): LatLng | null {
  if (!input) return null;
  const raw = String(input).trim();
  if (!raw) return null;
  const text = decode(raw);

  const plain = new RegExp("^" + NUM + SEP + NUM + "$").exec(text);
  if (plain) return pair(plain[1], plain[2]);

  // Only read coordinates out of Google Maps links (or bare query fragments), never unrelated text.
  const looksLikeLink = /google\.[a-z.]+\/maps|maps\.google\.|maps\.app\.goo\.gl|goo\.gl\/maps|g\.page|^[?&@!]/i.test(text) || /^https?:\/\//i.test(text);
  if (!looksLikeLink) return null;
  if (/^https?:\/\//i.test(text) && !sanitizeGoogleMapsUrl(text)) return null;

  // The place pin (!3d/!4d) is more exact than the map centre (@), so check it first.
  const bang = new RegExp("!3d" + NUM + "!4d" + NUM).exec(text);
  if (bang) {
    const p = pair(bang[1], bang[2]);
    if (p) return p;
  }
  for (const key of ["destination", "query", "q", "ll", "daddr", "sll", "center"]) {
    const m = new RegExp("[?&#]" + key + "=" + NUM + SEP + NUM + "(?:$|[&#\\s])", "i").exec(text);
    if (m) {
      const p = pair(m[1], m[2]);
      if (p) return p;
    }
  }
  const at = new RegExp("@" + NUM + "," + NUM).exec(text);
  if (at) {
    const p = pair(at[1], at[2]);
    if (p) return p;
  }
  // Path form: /maps/search/-25.7,+28.2 or /maps/place/-25.7,28.2
  const path = new RegExp("/maps/(?:search|place|dir)/(?:[^/]*/)*" + NUM + "," + NUM + "(?:/|$|\\?)").exec(text);
  if (path) {
    const p = pair(path[1], path[2]);
    if (p) return p;
  }
  return null;
}

const MAPS_HOSTS = new Set(["maps.google.com", "maps.app.goo.gl", "g.page"]);

/**
 * Returns the link when it is a safe https:// Google Maps URL, otherwise null.
 * Rejects javascript:, http:, credentials in the URL, and unrelated domains.
 */
export function sanitizeGoogleMapsUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const raw = String(url).trim();
  if (!raw || raw.length > 2000 || /[\s<>"'`]/.test(raw)) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  if (u.username || u.password) return null;
  const host = u.hostname.toLowerCase();
  const path = u.pathname;
  if (MAPS_HOSTS.has(host)) return raw;
  if ((host === "www.google.com" || host === "google.com") && (path === "/maps" || path.startsWith("/maps/"))) return raw;
  if (host === "goo.gl" && (path === "/maps" || path.startsWith("/maps/"))) return raw;
  return null;
}

function searchText(t: MapTarget): string {
  return [t.venue, t.city].map((s) => (s ?? "").trim()).filter(Boolean).join(", ");
}

/** Turn-by-turn directions link, or the best fallback. Null when there is nothing to point at. */
export function buildDirectionsUrl(t: MapTarget): string | null {
  if (isValidLatLng(t.latitude, t.longitude)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${toNum(t.latitude)},${toNum(t.longitude)}`;
  }
  const safe = sanitizeGoogleMapsUrl(t.mapsUrl);
  if (safe) return safe;
  const q = searchText(t);
  if (q) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  return null;
}

/** Link that drops a pin at the place, or the best fallback. */
export function buildMapPinUrl(t: MapTarget): string | null {
  if (isValidLatLng(t.latitude, t.longitude)) {
    return `https://www.google.com/maps/search/?api=1&query=${toNum(t.latitude)},${toNum(t.longitude)}`;
  }
  const safe = sanitizeGoogleMapsUrl(t.mapsUrl);
  if (safe) return safe;
  const q = searchText(t);
  if (q) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  return null;
}

/** Rounds GPS readings to 6 decimals (about 10 cm) so stored pins stay tidy. */
export function roundCoord(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

import { pickGooglePlace, pickNominatimPlace, roundedPoint, type Point } from "../../../lib/welcome-place";

export const dynamic = "force-dynamic";

/**
 * Reverse-geocode a rounded point. POST keeps coordinates out of URL logs.
 * Nothing is stored or logged here: the visitor's device caches the resulting place name.
 * Azantix has no Google Maps API key (its Google Maps integration uses keyless links), so this uses
 * OpenStreetMap Nominatim. If a server-side GOOGLE_MAPS_API_KEY is added later, Google is tried first.
 */
const USER_AGENT = "AzantixWelcome/1.0 (+https://www.azantix.co.za)";
const MIN_INTERVAL_MS = 1000;

let lastNominatim = 0;
let queue: Promise<unknown> = Promise.resolve();
let queued = 0;
// Concurrent requests for the same point share one lookup; entries are removed as soon as it finishes.
const inflight = new Map<string, Promise<{ place: string | null; provider: string }>>();

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function getJson(url: URL, headers?: Record<string, string>): Promise<unknown> {
  const res = await fetch(url, { cache: "no-store", headers, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error("Geocoder unavailable");
  return res.json();
}

function nominatim(p: Point): Promise<string | null> {
  if (queued >= 8) return Promise.resolve(null);
  queued++;
  const job = queue.then(async () => {
    const wait = lastNominatim + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastNominatim = Date.now();
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", p.lat.toFixed(2));
    url.searchParams.set("lon", p.lng.toFixed(2));
    url.searchParams.set("zoom", "14");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("accept-language", "en");
    return pickNominatimPlace(await getJson(url, { "User-Agent": USER_AGENT, Accept: "application/json" }));
  });
  const done = job.catch(() => null).finally(() => { queued--; });
  queue = done;
  return done;
}

async function lookup(p: Point): Promise<{ place: string | null; provider: string }> {
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (key) {
    try {
      const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
      url.searchParams.set("latlng", p.lat.toFixed(2) + "," + p.lng.toFixed(2));
      url.searchParams.set("language", "en");
      url.searchParams.set("key", key);
      const place = pickGooglePlace(await getJson(url));
      if (place) return { place, provider: "google" };
    } catch {
      /* fall back to OpenStreetMap */
    }
  }
  return { place: await nominatim(p), provider: "openstreetmap" };
}

export async function POST(req: Request) {
  let body: { lat?: unknown; lng?: unknown } | null = null;
  try {
    const text = await req.text();
    if (text.length > 500) return reply({ error: "Invalid location" }, 400);
    body = JSON.parse(text);
  } catch {
    return reply({ error: "Invalid location" }, 400);
  }
  const p = body && typeof body === "object" ? roundedPoint(body.lat, body.lng) : null;
  if (!p) return reply({ error: "Invalid location" }, 400);
  const id = p.lat.toFixed(2) + "," + p.lng.toFixed(2);
  let pending = inflight.get(id);
  if (!pending) {
    pending = lookup(p).finally(() => { inflight.delete(id); });
    inflight.set(id, pending);
  }
  try {
    return reply(await pending);
  } catch {
    return reply({ place: null, provider: "openstreetmap" });
  }
}

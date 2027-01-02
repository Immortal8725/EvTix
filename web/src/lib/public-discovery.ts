import { km } from "./nearby";

export type DiscoveryMode = "search" | "venue" | "map" | "near" | "filters";
export type Place = { lat: number; lng: number };
export type DiscoveryEvent = {
  id: string;
  slug: string;
  title: string;
  startDateTime: string;
  city?: string;
  venueName?: string;
  venueAddress?: string;
  category?: string;
  /** Organiser business name, used for interest-based Explore recommendations. */
  organiserName?: string;
  listingType?: string | null;
  /** Repeat rule ("none" when the event happens once), used to place recurring events in Market. */
  repeatRule?: string | null;
  activity?: string | null;
  fromPrice?: number | null;
  currency?: string;
  bannerImageUrl?: string;
  interestedCount?: number;
  lat?: number | null;
  lng?: number | null;
  /** Distance in km from the active search centre when returned by the radius API. */
  distanceKm?: number | null;
  /** Event ratings (V84): average to 1 decimal, null when nobody has rated yet. */
  averageRating?: number | null;
  ratingCount?: number | null;
};

/** Map an API /api/v1/events row into a DiscoveryEvent (used by both SSR and client fetches). */
export function toDiscoveryEvent(e: {
  id: string;
  slug: string;
  title: string;
  startDateTime: string;
  city?: string;
  venueName?: string;
  venueAddress?: string;
  listingType?: string | null;
  repeatRule?: string | null;
  activity?: string | null;
  currency?: string;
  category?: string;
  organizer?: { businessName?: string } | null;
  bannerImageUrl?: string;
  interestedCount?: number;
  ticketTypes?: { price: number; soldOut?: boolean }[];
  lat?: number | null;
  lng?: number | null;
  distanceKm?: number | null;
  averageRating?: number | null;
  ratingCount?: number | null;
}): DiscoveryEvent {
  const prices = (e.ticketTypes || []).filter((t) => !t.soldOut).map((t) => Number(t.price)).filter(Number.isFinite);
  return {
    id: e.id,
    slug: e.slug,
    title: e.title,
    startDateTime: e.startDateTime,
    city: e.city,
    venueName: e.venueName,
    venueAddress: e.venueAddress,
    listingType: e.listingType,
    repeatRule: e.repeatRule ?? null,
    activity: e.activity ?? null,
    currency: e.currency,
    category: e.category,
    organiserName: e.organizer?.businessName,
    bannerImageUrl: e.bannerImageUrl,
    interestedCount: e.interestedCount,
    fromPrice: prices.length ? Math.min(...prices) : null,
    lat: e.lat,
    lng: e.lng,
    distanceKm: e.distanceKm ?? null,
    averageRating: e.averageRating ?? null,
    ratingCount: e.ratingCount ?? null,
  };
}

export function placeLabel(value?: string | null) {
  return (value ?? "").trim().replace(/\s+/g, " ");
}

function key(value?: string | null) {
  return placeLabel(value).toLocaleLowerCase("en-ZA");
}

export function locationChoices(events: DiscoveryEvent[], city = "") {
  const cities = new Map<string, string>();
  const venues = new Map<string, string>();
  for (const e of events) {
    const cityKey = key(e.city);
    const venueKey = key(e.venueName);
    if (!cityKey) continue;
    if (!cities.has(cityKey)) cities.set(cityKey, placeLabel(e.city));
    if (cityKey === key(city) && venueKey && !venues.has(venueKey)) venues.set(venueKey, placeLabel(e.venueName));
  }
  const order = (a: string, b: string) => a.localeCompare(b, "en-ZA");
  return { cities: [...cities.values()].sort(order), venues: [...venues.values()].sort(order) };
}

export function discoverEvents(events: DiscoveryEvent[], options: { query?: string; city?: string; venue?: string } = {}) {
  const words = key(options.query).split(" ").filter(Boolean);
  const city = key(options.city);
  const venue = key(options.venue);
  return events.filter((e) => {
    if (city && key(e.city) !== city) return false;
    if (city && venue && key(e.venueName) !== venue) return false;
    const haystack = [e.title, e.city, e.venueName, e.venueAddress, e.category].map(key).join(" ");
    return words.every((word) => haystack.includes(word));
  });
}

/** Real organiser coordinates only. Never substitute a city/town centre. */
export function exactPosition(e: { lat?: number | null; lng?: number | null }): Place | null {
  const { lat, lng } = e;
  // Same rough South African bounds used by the event map API to reject misconfigured points.
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)
    || lat < -35.2 || lat > -21.9 || lng < 16.3 || lng > 33.1) return null;
  return { lat, lng };
}

export function nearDiscovery(events: DiscoveryEvent[], here: Place, radius: number) {
  return events.flatMap((e) => {
    const point = exactPosition(e);
    if (!point) return [];
    const distanceKm = km(here.lat, here.lng, point.lat, point.lng);
    return distanceKm <= radius ? [{ ...e, distanceKm }] : [];
  }).sort((a, b) => a.distanceKm - b.distanceKm);
}

export function discoveryPins(events: DiscoveryEvent[]) {
  const groups = new Map<string, { slug: string; title: string; venue: string; lat: number; lng: number; interested: number; events: number; slugs: string[] }>();
  for (const e of events) {
    const point = exactPosition(e);
    if (!point) continue;
    const pointKey = `${point.lat},${point.lng}`;
    const group = groups.get(pointKey);
    if (group) {
      group.events++;
      group.slugs.push(e.slug);
      group.interested += e.interestedCount || 0;
      group.title = group.venue;
    } else {
      groups.set(pointKey, { ...point, slug: e.slug, title: e.title, venue: placeLabel(e.venueName) || e.title, interested: e.interestedCount || 0, events: 1, slugs: [e.slug] });
    }
  }
  return [...groups.values()];
}

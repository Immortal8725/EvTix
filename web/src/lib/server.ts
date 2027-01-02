import { publicEvents } from "./listing";
const API = process.env.API_INTERNAL_URL || "http://127.0.0.1:18080";

export type TicketType = {
  id: string;
  name: string;
  price: number;
  quantityAvailable: number;
  quantitySold?: number;
  description?: string;
  soldOut: boolean;
  maxPerOrder: number;
  studentOnly?: boolean;
  /** Normal price; `price` is what it costs right now (the sale price while a sale runs). */
  basePrice?: number;
  onSale?: boolean;
  wasPrice?: number;
  saleEndsAt?: string;
  saleLeft?: number;
};

export type Event = {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  bannerImageUrl?: string;
  posterVersion?: number | null;
  repeatRule?: string;
  repeatUntil?: string | null;
  startDateTime: string;
  endDateTime: string;
  venueName: string;
  venueAddress: string;
  city: string;
  country?: string;
  status?: string;
  currency?: string;
  community?: string;
  campus?: string;
  venueSlug?: string;
  musicRights?: boolean;
  studentGated?: boolean;
  activity?: string;
  audience?: string;
  interestedCount?: number;
  averageRating?: number | null;
  ratingCount?: number | null;
  holdersCount?: number;
  lat?: number;
  lng?: number;
  mapsUrl?: string | null;
  /** Set by the radius filter (API or client fallback). */
  distanceKm?: number;
  ageRestriction: string;
  soldOut: boolean;
  feeAbsorbed: boolean;
  refundPolicy: string;
  queueEnabled?: boolean;
  bigOnsale?: boolean;
  onsaleAt?: string;
  roomOpensAt?: string;
  queueStartsAt?: string;
  queueBatchSize?: number;
  sealHoursBefore?: number | null;
  ticketTypes: TicketType[];
  /** "external": shown here, tickets sold by the organiser elsewhere (externalTicketUrl). */
  listingType?: "azantix" | "external" | "drop_in";
  externalTicketUrl?: string | null;
  externalTicketLabel?: string | null;
  externalSourceNote?: string | null;
  organizer?: { id?: string; businessName: string; slug?: string; followerCount?: number; following?: boolean; isVerified?: boolean };
};

export async function fetchEventsGeo(params: {
  lat?: number;
  lng?: number;
  radiusKm?: number;
  city?: string;
  includeNearby?: boolean;
  minResults?: number;
}): Promise<{ events: Event[]; nearbyEvents: Event[]; total: number; radiusKm?: number }> {
  const url = new URL("/api/v1/events", API);
  if (params.lat != null && params.lng != null && params.radiusKm != null) {
    url.searchParams.set("lat", (Math.round(params.lat * 100) / 100).toFixed(2));
    url.searchParams.set("lng", (Math.round(params.lng * 100) / 100).toFixed(2));
    url.searchParams.set("radiusKm", String(params.radiusKm));
    if (params.includeNearby !== false) url.searchParams.set("includeNearby", "true");
    if (params.minResults != null) url.searchParams.set("minResults", String(params.minResults));
  }
  if (params.city) url.searchParams.set("city", params.city);
  const res = await fetch(url, { next: { revalidate: 30 } });
  if (!res.ok) throw new Error(`API ${res.status}`);
  const data = (await res.json()) as { events?: Event[]; nearbyEvents?: Event[]; total?: number; radiusKm?: number };
  const events = data.events || [];
  return {
    events,
    nearbyEvents: data.nearbyEvents || [],
    total: data.total ?? events.length,
    radiusKm: data.radiusKm,
  };
}

export async function fetchEvents(query = "") {
  const url = new URL("/api/v1/events", API);
  if (query) url.searchParams.set("q", query);
  const res = await fetch(url, { next: { revalidate: 30 } });
  if (!res.ok) {
    throw new Error("Could not load events");
  }
  const data = (await res.json()) as { events: Event[] };
  // Public lists never show past, cancelled or test events (the event page itself still opens).
  return publicEvents(data.events || []);
}

/** Home-page hero slides (featured first, then soonest upcoming with a poster). Never throws: no slides hides the carousel. */
export async function fetchHero() {
  try {
    const res = await fetch(new URL("/api/v1/events/hero", API), { next: { revalidate: 60 } });
    if (!res.ok) return [];
    const data = (await res.json()) as { events?: (Event & { featured?: boolean })[] };
    return publicEvents(data.events || []).filter((e) => !!e.bannerImageUrl).slice(0, 5);
  } catch {
    return [];
  }
}

/** Free Trending row. Never throws: an empty list hides the row. */
export async function fetchTrending() {
  try {
    const res = await fetch(new URL("/api/v1/events/trending", API), { next: { revalidate: 300 } });
    if (!res.ok) return [];
    return (await res.json()) as import("@/components/trending-row").TrendingEvent[];
  } catch {
    return [];
  }
}

export async function fetchEvent(slug: string) {
  const res = await fetch(`${API}/api/v1/events/${encodeURIComponent(slug)}`, { next: { revalidate: 30 } });
  if (!res.ok) return null;
  return (await res.json()) as Event;
}

export type ActivitySession = { id: string; startsAt: string; endsAt: string; status: string };

export async function fetchActivitySessions(eventId: string): Promise<ActivitySession[] | null> {
  try {
    const res = await fetch(`${API}/api/v1/events/${encodeURIComponent(eventId)}/sessions`, { next: { revalidate: 30 } });
    return res.ok ? await res.json() as ActivitySession[] : null;
  } catch {
    return null;
  }
}

export type ResaleListing = {
  id: string;
  status: string;
  askingPrice: number;
  faceValue: number;
  maxAsk: number;
  ticketType: string;
  event: {
    id: string;
    title: string;
    slug: string;
    venueName: string;
    city: string;
    startDateTime: string;
    bannerImageUrl?: string;
  };
};

export async function fetchResale() {
  const res = await fetch(`${API}/api/v1/resale`, { cache: "no-store" });
  if (!res.ok) throw new Error("Could not load resale");
  const data = (await res.json()) as { listings: ResaleListing[] };
  return data.listings || [];
}

export async function fetchListing(id: string) {
  const res = await fetch(`${API}/api/v1/resale/${encodeURIComponent(id)}`, { cache: "no-store" });
  if (!res.ok) return null;
  return (await res.json()) as ResaleListing;
}

export async function fetchVenue(slug: string) {
  const res = await fetch(`${API}/api/v1/venues/${encodeURIComponent(slug)}`, { cache: "no-store" });
  if (!res.ok) return null;
  return (await res.json()) as {
    venue: { name: string; slug: string; city: string; tagline: string; brandColor: string };
    events: { id: string; title: string; slug: string; startDateTime: string; city: string; bannerImageUrl?: string }[];
  };
}

export type CrewPerson = {
  id: string;
  name: string;
  city: string;
  roles: string[];
  dayRate?: number;
  bio: string;
  roster: string;
};

export type CrewNeedCard = {
  id: string;
  eventId: string;
  eventTitle: string;
  city: string;
  role: string;
  shift: string;
  headcount: number;
  filled: number;
  rate: number;
  note: string;
  status: string;
  responseCount: number;
};

export async function fetchCrew(role?: string) {
  const url = new URL("/api/v1/crew", API);
  if (role) url.searchParams.set("role", role);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) return [];
  const data = (await res.json()) as { crew: CrewPerson[] };
  return data.crew || [];
}

export async function fetchCrewNeeds(role?: string) {
  const url = new URL("/api/v1/crew/needs", API);
  if (role) url.searchParams.set("role", role);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) return [];
  const data = (await res.json()) as { needs: CrewNeedCard[] };
  return data.needs || [];
}

export async function fetchJobs() {
  const res = await fetch(`${API}/api/v1/jobs`, { cache: "no-store" });
  if (!res.ok) return [];
  const data = (await res.json()) as { jobs: { id: string; title: string; trade: string; budget: number; status: string; bidCount: number; description: string }[] };
  return data.jobs || [];
}

export async function fetchStokvels() {
  const res = await fetch(`${API}/api/v1/stokvels`, { cache: "no-store" });
  if (!res.ok) return [];
  const data = (await res.json()) as { stokvels: { id: string; name: string; pooled: number; targetAmount: number; status: string; event: { title: string } }[] };
  return data.stokvels || [];
}

export async function fetchProfile(kind: "artist" | "organiser" | "venue", slug: string) {
  const res = await fetch(`${API}/api/v1/profiles/${kind}/${encodeURIComponent(slug)}`, { next: { revalidate: 30 } });
  if (!res.ok) return null;
  return (await res.json()) as import("./profiles").Profile;
}

export async function fetchBlog(tag?: string, page = 0) {
  const url = new URL("/api/v1/blog", API);
  if (tag) url.searchParams.set("tag", tag);
  if (page) url.searchParams.set("page", String(page));
  try {
    const res = await fetch(url, { next: { revalidate: 60 } });
    if (!res.ok) return { posts: [], page, hasMore: false } as import("./blog").BlogPage;
    return (await res.json()) as import("./blog").BlogPage;
  } catch {
    return { posts: [], page, hasMore: false } as import("./blog").BlogPage;
  }
}

export async function fetchBlogPost(slug: string) {
  try {
    const res = await fetch(`${API}/api/v1/blog/posts/${encodeURIComponent(slug)}`, { next: { revalidate: 60 } });
    if (!res.ok) return null;
    return (await res.json()) as import("./blog").BlogPost;
  } catch {
    return null;
  }
}

export async function fetchBlogSitemap() {
  try {
    const res = await fetch(`${API}/api/v1/blog/sitemap`, { next: { revalidate: 600 } });
    if (!res.ok) return [];
    return (await res.json()) as { slug: string; updatedAt?: string }[];
  } catch {
    return [];
  }
}

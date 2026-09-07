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
};

export type Event = {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  bannerImageUrl?: string;
  startDateTime: string;
  endDateTime: string;
  venueName: string;
  venueAddress: string;
  city: string;
  ageRestriction: string;
  soldOut: boolean;
  feeAbsorbed: boolean;
  refundPolicy: string;
  ticketTypes: TicketType[];
  organizer?: { businessName: string };
};

export async function fetchEvents(query = "") {
  const url = new URL("/api/v1/events", API);
  if (query) url.searchParams.set("q", query);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error("Could not load events");
  }
  const data = (await res.json()) as { events: Event[] };
  return data.events || [];
}

export async function fetchEvent(slug: string) {
  const res = await fetch(`${API}/api/v1/events/${encodeURIComponent(slug)}`, { cache: "no-store" });
  if (!res.ok) return null;
  return (await res.json()) as Event;
}

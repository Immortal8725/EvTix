import { radiusCentre, withinRadius } from "./nearby";

// Home page filters. Public pages are South Africa only; the API still supports other countries.

export type Browsable = { title: string; lat?: number | null; lng?: number | null; distanceKm?: number; city?: string; country?: string; category?: string; campus?: string; venueName?: string };

export const PLACES = [
  { id: "all", label: "All of SA" },
  { id: "Johannesburg", label: "Johannesburg", match: ["johannesburg", "joburg", "soweto", "sandton", "braamfontein"] },
  { id: "Pretoria", label: "Pretoria", match: ["pretoria", "tshwane", "hatfield", "soshanguve"] },
  { id: "Cape Town", label: "Cape Town", match: ["cape town", "stellenbosch"] },
  { id: "Durban", label: "Durban", match: ["durban", "ethekwini", "umhlanga"] },
  { id: "campus", label: "Campus events" },
] as const;

export const CATS = [
  { id: "all", label: "All" },
  { id: "nightlife", label: "Nightlife" },
  { id: "music", label: "Music" },
  { id: "religious", label: "Church & gospel" },
  { id: "community", label: "Community" },
  { id: "sports", label: "Sport" },
];

export function isSouthAfrican(e: Browsable) {
  return (e.country || "ZA") === "ZA";
}

export type Near = { radiusKm: number | null; here?: { lat: number; lng: number } | null };

/** Radius centre for the home page: live position, else the chosen city, else Pretoria. */
export function centreFor(place: string, here?: { lat: number; lng: number } | null): [number, number] {
  return radiusCentre(here || null, PLACES.some((p) => p.id === place && "match" in p) ? place : "");
}

export function browse<T extends Browsable>(events: T[], place: string, cat: string, q: string, near?: Near): T[] {
  const base = browseText(events, place, cat, q);
  if (!near || near.radiusKm == null) return base;
  const centre = centreFor(place, near.here);
  return withinRadius(
    base.map((e) => ({ ...e, lat: e.lat == null ? e.lat : Number(e.lat), lng: e.lng == null ? e.lng : Number(e.lng) })),
    centre,
    near.radiusKm,
  ) as T[];
}

function browseText<T extends Browsable>(events: T[], place: string, cat: string, q: string): T[] {
  const needle = q.trim().toLowerCase();
  const spot = PLACES.find((p) => p.id === place);
  return events.filter((e) => {
    if (!isSouthAfrican(e)) return false;
    if (cat !== "all" && e.category !== cat) return false;
    if (place === "campus" && !e.campus) return false;
    if (spot && "match" in spot) {
      const city = (e.city || "").toLowerCase();
      if (!spot.match.some((m) => city.includes(m))) return false;
    }
    if (!needle) return true;
    return [e.title, e.city, e.venueName, e.campus].some((v) => (v || "").toLowerCase().includes(needle));
  });
}

export function filtersOn(place: string, cat: string, q: string, radiusKm: number | null = null) {
  return place !== "all" || cat !== "all" || q.trim() !== "" || radiusKm != null;
}

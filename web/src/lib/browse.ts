// Home page filters. Public pages are South Africa only; the API still supports other countries.

export type Browsable = { title: string; city?: string; country?: string; category?: string; campus?: string; venueName?: string };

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

export function browse<T extends Browsable>(events: T[], place: string, cat: string, q: string): T[] {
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

export function filtersOn(place: string, cat: string, q: string) {
  return place !== "all" || cat !== "all" || q.trim() !== "";
}

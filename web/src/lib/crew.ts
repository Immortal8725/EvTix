export const CREW_ROLES = [
  { id: "sound", label: "Sound" },
  { id: "security", label: "Security" },
  { id: "bar", label: "Bar" },
  { id: "lighting", label: "Lighting" },
  { id: "doors", label: "Doors" },
  { id: "photographer", label: "Photographer" },
  { id: "videographer", label: "Videographer" },
  { id: "camera", label: "Camera operator" },
  { id: "dj", label: "DJ" },
  { id: "mc", label: "MC" },
  { id: "usher", label: "Usher" },
  { id: "decor", label: "Décor" },
  { id: "makeup", label: "Make-up" },
  { id: "medic", label: "Medic" },
  { id: "stage", label: "Stagehand" },
  { id: "runner", label: "Runner" },
] as const;

/** Skills whose profiles should show a portfolio. */
export const PORTFOLIO_SKILLS = new Set(["photographer", "videographer", "camera", "dj", "decor", "makeup"]);

export const CREW_SHIFTS = [
  { id: "load-in", label: "Load-in" },
  { id: "doors", label: "Doors" },
  { id: "show", label: "Show" },
  { id: "strike", label: "Strike" },
] as const;

/** Base areas for crew profiles. Only the area name is shown; the API rounds coordinates to about 1 km and never returns them. */
export const CREW_AREAS = [
  { name: "Braamfontein", city: "Johannesburg", lat: -26.19, lng: 28.03 },
  { name: "Melville", city: "Johannesburg", lat: -26.18, lng: 28.01 },
  { name: "Rosebank", city: "Johannesburg", lat: -26.15, lng: 28.04 },
  { name: "Sandton", city: "Johannesburg", lat: -26.11, lng: 28.06 },
  { name: "Soweto", city: "Johannesburg", lat: -26.25, lng: 27.86 },
  { name: "Alexandra", city: "Johannesburg", lat: -26.1, lng: 28.1 },
  { name: "Fourways", city: "Johannesburg", lat: -26.02, lng: 28.01 },
  { name: "Midrand", city: "Johannesburg", lat: -25.99, lng: 28.13 },
  { name: "Tembisa", city: "Johannesburg", lat: -25.99, lng: 28.23 },
  { name: "Germiston", city: "Ekurhuleni", lat: -26.22, lng: 28.17 },
  { name: "Centurion", city: "Pretoria", lat: -25.86, lng: 28.19 },
  { name: "Hatfield", city: "Pretoria", lat: -25.75, lng: 28.24 },
  { name: "Pretoria Central", city: "Pretoria", lat: -25.75, lng: 28.19 },
  { name: "Mamelodi", city: "Pretoria", lat: -25.72, lng: 28.39 },
  { name: "Soshanguve", city: "Pretoria", lat: -25.52, lng: 28.1 },
  { name: "Cape Town CBD", city: "Cape Town", lat: -33.92, lng: 18.42 },
  { name: "Khayelitsha", city: "Cape Town", lat: -34.04, lng: 18.68 },
  { name: "Durban CBD", city: "Durban", lat: -29.86, lng: 31.02 },
  { name: "Umlazi", city: "Durban", lat: -29.97, lng: 30.88 },
  { name: "Gqeberha", city: "Gqeberha", lat: -33.96, lng: 25.6 },
  { name: "Bloemfontein", city: "Bloemfontein", lat: -29.12, lng: 26.21 },
  { name: "Polokwane", city: "Polokwane", lat: -23.9, lng: 29.45 },
] as const;

export function crewLabel(id?: string) {
  if (!id) return "";
  return CREW_ROLES.find((role) => role.id === id)?.label || CREW_SHIFTS.find((shift) => shift.id === id)?.label || id;
}

export type CrewCard = {
  id: string;
  kind: "individual" | "company";
  name: string;
  contactName?: string;
  companyName?: string;
  teamSize?: number;
  headline?: string;
  roles: string[];
  area?: string;
  city?: string;
  travelKm?: number;
  yearsExperience?: number;
  bio?: string;
  dayRate?: number;
  psiraRegistered?: boolean;
  psiraNumber?: string;
  hasBase?: boolean;
  distanceKm?: number;
  bookedShifts?: number;
  portfolio: { id: string; kind: string; url: string; caption?: string }[];
};

export type HireRequest = {
  id: string;
  status: "pending" | "accepted" | "declined" | "cancelled";
  role: string;
  shift: string;
  rate: number;
  message?: string;
  distanceKm?: number;
  eventId: string;
  eventTitle: string;
  eventStart?: string;
  venue?: string;
  organiser: string;
  crewId: string;
  crewName: string;
  crewArea?: string;
  declineReason?: string;
  contactPhone?: string | null;
  createdAt?: string;
};

export function isImageLink(url: string) {
  return /^https:\/\/(picsum\.photos|images\.unsplash\.com|res\.cloudinary\.com)\//.test(url) || /\.(jpe?g|png|webp)(\?|$)/i.test(url);
}

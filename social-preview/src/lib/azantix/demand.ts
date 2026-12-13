export type DemandArea = {
  id: string;
  city: string;
  name: string;
  lat: number;
  lng: number;
  buyers: number;
};

export type VenuePin = {
  slug: string;
  city: string;
  lat: number;
  lng: number;
};

export const cityCenters: Record<string, { lat: number; lng: number }> = {
  Johannesburg: { lat: -26.2041, lng: 28.0473 },
  "Cape Town": { lat: -33.9249, lng: 18.4241 },
  Durban: { lat: -29.8587, lng: 31.0218 },
};

export const demandAreas: DemandArea[] = [
  { id: "soweto", city: "Johannesburg", name: "Soweto", lat: -26.2485, lng: 27.854, buyers: 180 },
  { id: "maboneng", city: "Johannesburg", name: "Maboneng", lat: -26.2043, lng: 28.0587, buyers: 96 },
  { id: "braamfontein", city: "Johannesburg", name: "Braamfontein", lat: -26.1936, lng: 28.034, buyers: 74 },
  { id: "rosebank", city: "Johannesburg", name: "Rosebank", lat: -26.1461, lng: 28.0436, buyers: 142 },
  { id: "sandton", city: "Johannesburg", name: "Sandton", lat: -26.107, lng: 28.0567, buyers: 228 },
  { id: "khayelitsha", city: "Cape Town", name: "Khayelitsha", lat: -34.0407, lng: 18.6774, buyers: 164 },
  { id: "observatory", city: "Cape Town", name: "Observatory", lat: -33.9378, lng: 18.4682, buyers: 98 },
  { id: "woodstock", city: "Cape Town", name: "Woodstock", lat: -33.927, lng: 18.452, buyers: 118 },
  { id: "cbd", city: "Cape Town", name: "City Bowl", lat: -33.9258, lng: 18.4232, buyers: 84 },
  { id: "sea-point", city: "Cape Town", name: "Sea Point", lat: -33.91, lng: 18.388, buyers: 136 },
  { id: "berea", city: "Durban", name: "Berea", lat: -29.851, lng: 31.001, buyers: 72 },
  { id: "florida", city: "Durban", name: "Florida Road", lat: -29.8385, lng: 31.0115, buyers: 156 },
  { id: "point", city: "Durban", name: "The Point", lat: -29.8705, lng: 31.045, buyers: 64 },
  { id: "umhlanga", city: "Durban", name: "Umhlanga", lat: -29.7276, lng: 31.082, buyers: 124 },
];

export const venuePins: VenuePin[] = [
  { slug: "atlas-hall", city: "Johannesburg", lat: -26.2038, lng: 28.0575 },
  { slug: "the-yard", city: "Cape Town", lat: -33.9275, lng: 18.4505 },
];

export type VenueFrequency = {
  slug: string;
  once: number;
  returning: number;
  regulars: number;
  visits: number;
  nights: number;
  nightsTrend: number[];
};

export const venueFrequency: VenueFrequency[] = [
  { slug: "atlas-hall", once: 640, returning: 248, regulars: 92, visits: 1860, nights: 14, nightsTrend: [86, 110, 98, 140, 128, 156] },
  { slug: "the-yard", once: 420, returning: 196, regulars: 74, visits: 1240, nights: 11, nightsTrend: [64, 72, 88, 70, 96, 112] },
];

export function frequencyFor(slug: string) {
  return venueFrequency.find((row) => row.slug === slug);
}

export type Split = { label: string; value: number };

export const eventDemand: Record<string, { once: number; returning: number; regulars: number; trend: number[] }> = {
  "afro-house-fridays": { once: 78, returning: 36, regulars: 14, trend: [40, 62, 88, 110, 128] },
  "candle-and-brass": { once: 46, returning: 20, regulars: 8, trend: [18, 28, 44, 60, 74] },
  "signal-after-dark": { once: 58, returning: 26, regulars: 12, trend: [22, 40, 58, 80, 96] },
  "dust-and-gold": { once: 520, returning: 240, regulars: 100, trend: [180, 320, 480, 640, 860] },
  "braai-and-beats": { once: 310, returning: 70, regulars: 30, trend: [80, 140, 220, 300, 410] },
};

export const artistDemand: Record<string, { repeat: number; cities: Split[]; venues: Split[] }> = {
  "kabelo-dlamini": {
    repeat: 38,
    cities: [
      { label: "Johannesburg", value: 210 },
      { label: "Cape Town", value: 140 },
      { label: "Durban", value: 40 },
    ],
    venues: [
      { label: "Atlas Hall", value: 190 },
      { label: "The Yard", value: 120 },
    ],
  },
  "lerato-maseko": {
    repeat: 44,
    cities: [
      { label: "Cape Town", value: 160 },
      { label: "Johannesburg", value: 90 },
    ],
    venues: [
      { label: "The Yard", value: 150 },
      { label: "Atlas Hall", value: 80 },
    ],
  },
};

export function areasIn(city: string) {
  return demandAreas.filter((area) => area.city === city);
}

export function pinsIn(city: string) {
  return venuePins.filter((pin) => pin.city === city);
}

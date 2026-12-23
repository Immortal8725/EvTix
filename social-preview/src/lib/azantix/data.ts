export type RoleId = "doors" | "sound" | "bar" | "security" | "lighting";

export const ROLES: { id: RoleId; label: string }[] = [
  { id: "doors", label: "Doors" },
  { id: "sound", label: "Sound" },
  { id: "bar", label: "Bar" },
  { id: "security", label: "Security" },
  { id: "lighting", label: "Lighting" },
];

export const CITIES = ["Johannesburg", "Cape Town", "Durban"] as const;

export type Artist = {
  slug: string;
  name: string;
  photo: string;
  city: string;
  genres: string[];
  bio: string;
  followers: number;
  verified: boolean;
};

export type Venue = {
  slug: string;
  name: string;
  photo: string;
  cover: string;
  city: string;
  address: string;
  bio: string;
  followers: number;
  verified: boolean;
  rating: number;
  reviewCount: number;
};

export type EventItem = {
  slug: string;
  title: string;
  image: string;
  city: string;
  venueSlug: string;
  artistSlug: string;
  when: string;
  price: number;
  caption: string;
  likes: number;
  going: number;
  interested: number;
  friends: string[];
  story: boolean;
};

export type Gig = {
  id: string;
  eventSlug: string;
  role: RoleId;
  shift: string;
  rate: number;
  headcount: number;
  filled: number;
  note: string;
};

export type CrewMember = {
  id: string;
  name: string;
  photo: string;
  city: string;
  roles: RoleId[];
  dayRate: number;
  rating: number;
  jobs: number;
  bio: string;
  recent: { event: string; role: string; date: string }[];
};

export type Review = { id: string; name: string; rating: number; text: string };

export const artists: Artist[] = [
  {
    slug: "lerato-maseko",
    name: "Lerato Maseko",
    photo: "/media/lerato.jpg",
    city: "Johannesburg",
    genres: ["Jazz", "Soul"],
    bio: "Voice first, always. Lerato writes late-night songs and plays rooms small enough that you can hear the room breathe.",
    followers: 18420,
    verified: true,
  },
  {
    slug: "kabelo-dlamini",
    name: "Kabelo Dlamini",
    photo: "/media/kabelo.jpg",
    city: "Cape Town",
    genres: ["Amapiano", "House"],
    bio: "Kabelo builds long sets that start low and leave the floor louder than they found it. Fridays belong to the room.",
    followers: 42110,
    verified: true,
  },
];

export const venues: Venue[] = [
  {
    slug: "atlas-hall",
    name: "Atlas Hall",
    photo: "/media/glass-hall.jpg",
    cover: "/media/glass-hall.jpg",
    city: "Johannesburg",
    address: "Maboneng, Johannesburg",
    bio: "A glass hall with a serious sound system and a door that knows the neighbourhood. Built for nights that run past midnight.",
    followers: 9600,
    verified: true,
    rating: 4.6,
    reviewCount: 128,
  },
  {
    slug: "the-yard",
    name: "The Yard",
    photo: "/media/brick-venue.jpg",
    cover: "/media/brick-venue.jpg",
    city: "Cape Town",
    address: "Woodstock, Cape Town",
    bio: "Brick, warm light, and a stage close enough to touch. The Yard books voices, small bands, and the occasional rooftop spillover.",
    followers: 7320,
    verified: true,
    rating: 4.8,
    reviewCount: 86,
  },
];

export const events: EventItem[] = [
  {
    slug: "afro-house-fridays",
    title: "Afro House Fridays",
    image: "/media/amapiano.jpg",
    city: "Johannesburg",
    venueSlug: "atlas-hall",
    artistSlug: "kabelo-dlamini",
    when: "Fri 19 Dec · 21:00",
    price: 180,
    caption: "Kabelo takes the room from dusk to close. Doors at nine, no guest list after eleven.",
    likes: 842,
    going: 128,
    interested: 340,
    friends: ["Amahle", "Neo", "Sipho"],
    story: true,
  },
  {
    slug: "candle-and-brass",
    title: "Candle & Brass",
    image: "/media/jazz.jpg",
    city: "Cape Town",
    venueSlug: "the-yard",
    artistSlug: "lerato-maseko",
    when: "Sat 20 Dec · 19:30",
    price: 220,
    caption: "Lerato with a trio, candles on the tables, and a set that stays under an hour so the songs can land.",
    likes: 510,
    going: 74,
    interested: 190,
    friends: ["Zanele", "Liam"],
    story: true,
  },
  {
    slug: "signal-after-dark",
    title: "Signal After Dark",
    image: "/media/rooftop.jpg",
    city: "Cape Town",
    venueSlug: "the-yard",
    artistSlug: "kabelo-dlamini",
    when: "Sun 21 Dec · 18:00",
    price: 160,
    caption: "Rooftop, mountain in the frame, and a short sunset set before the city lights take over.",
    likes: 390,
    going: 96,
    interested: 210,
    friends: ["Amahle"],
    story: true,
  },
  {
    slug: "dust-and-gold",
    title: "Dust & Gold",
    image: "/media/festival.jpg",
    city: "Johannesburg",
    venueSlug: "atlas-hall",
    artistSlug: "lerato-maseko",
    when: "Sat 3 Jan · 14:00",
    price: 420,
    caption: "One stage, late afternoon sun, and a bill that moves from voice to house as the dust settles.",
    likes: 1204,
    going: 860,
    interested: 2100,
    friends: ["Neo", "Thabo", "Amahle"],
    story: false,
  },
  {
    slug: "braai-and-beats",
    title: "Braai & Beats",
    image: "/media/market.jpg",
    city: "Durban",
    venueSlug: "atlas-hall",
    artistSlug: "kabelo-dlamini",
    when: "Thu 18 Dec · 17:00",
    price: 0,
    caption: "A night market with food, a small system, and no ticket. Come hungry.",
    likes: 276,
    going: 410,
    interested: 180,
    friends: ["Lerato"],
    story: false,
  },
];

export const gigs: Gig[] = [
  {
    id: "door-fridays",
    eventSlug: "afro-house-fridays",
    role: "doors",
    shift: "Show",
    rate: 450,
    headcount: 4,
    filled: 2,
    note: "Lead plus three. From 18:00 until the street clears.",
  },
  {
    id: "sound-candle",
    eventSlug: "candle-and-brass",
    role: "sound",
    shift: "Load-in",
    rate: 2200,
    headcount: 1,
    filled: 0,
    note: "FOH from 14:00. Bring a spare DI.",
  },
  {
    id: "bar-signal",
    eventSlug: "signal-after-dark",
    role: "bar",
    shift: "Show",
    rate: 380,
    headcount: 3,
    filled: 1,
    note: "Two service wells on the roof. Experience with a busy rail helps.",
  },
  {
    id: "security-dust",
    eventSlug: "dust-and-gold",
    role: "security",
    shift: "Show",
    rate: 650,
    headcount: 6,
    filled: 1,
    note: "Perimeter and stage left. PSIRA number required before the shift.",
  },
  {
    id: "lighting-dust",
    eventSlug: "dust-and-gold",
    role: "lighting",
    shift: "Strike",
    rate: 900,
    headcount: 2,
    filled: 0,
    note: "Strike after the last set. Daylight load-out.",
  },
];

export const crew: CrewMember[] = [
  {
    id: "thandiwe",
    name: "Thandiwe Nkosi",
    photo: "/media/thandiwe.jpg",
    city: "Johannesburg",
    roles: ["doors", "security"],
    dayRate: 950,
    rating: 4.9,
    jobs: 8,
    bio: "Door lead for rooms that fill fast. Calm on the rope, clear with the team.",
    recent: [
      { event: "Afro House Fridays", role: "Doors", date: "12 Nov" },
      { event: "Harbour Session", role: "Security", date: "3 Nov" },
      { event: "Yard Late Show", role: "Doors", date: "18 Oct" },
    ],
  },
  {
    id: "musa",
    name: "Musa Khumalo",
    photo: "/media/musa.jpg",
    city: "Cape Town",
    roles: ["sound", "lighting"],
    dayRate: 1800,
    rating: 4.7,
    jobs: 14,
    bio: "FOH for small rooms and festival side stages. Generator-safe and on time for load-in.",
    recent: [
      { event: "Candle & Brass", role: "Sound", date: "2 Dec" },
      { event: "Signal After Dark", role: "Sound", date: "16 Nov" },
      { event: "Dust & Gold", role: "Lighting", date: "4 Jan" },
    ],
  },
];

export const seedReviews: Record<string, Review[]> = {
  "afro-house-fridays": [
    { id: "r1", name: "Amahle", rating: 5, text: "The system was loud in the right way and the door stayed fair." },
    { id: "r2", name: "Neo", rating: 4, text: "Packed by ten. Worth the queue." },
  ],
  "candle-and-brass": [
    { id: "r3", name: "Zanele", rating: 5, text: "You could hear every word. The room felt looked after." },
  ],
  "atlas-hall": [
    { id: "r4", name: "Thabo", rating: 5, text: "Clean load-in and a sound system that does not fight the room." },
    { id: "r5", name: "Liam", rating: 4, text: "Parking is tight. The hall itself is excellent." },
  ],
  "the-yard": [
    { id: "r6", name: "Amahle", rating: 5, text: "Warm, close, and the staff knew the show." },
  ],
};

export type Stall = {
  slug: string;
  name: string;
  city: string;
  kind: string;
  photo: string;
  blurb: string;
  rate: number;
};

export const stalls: Stall[] = [
  {
    slug: "gold-grill",
    name: "Gold Grill",
    city: "Johannesburg",
    kind: "Food",
    photo: "/media/market.jpg",
    blurb: "Coals, boerewors, and a short queue. Fits a courtyard or a hall foyer.",
    rate: 2500,
  },
  {
    slug: "night-prints",
    name: "Night Prints",
    city: "Cape Town",
    kind: "Merch",
    photo: "/media/market.jpg",
    blurb: "Same-night prints and a small rail. Power for one heat press.",
    rate: 1200,
  },
];

export function stallBy(slug: string) {
  return stalls.find((stall) => stall.slug === slug);
}

export function artistBy(slug: string) {
  return artists.find((a) => a.slug === slug);
}

export function venueBy(slug: string) {
  return venues.find((v) => v.slug === slug);
}

export function eventBy(slug: string) {
  return events.find((e) => e.slug === slug);
}

export function gigBy(id: string) {
  return gigs.find((g) => g.id === id);
}

export function crewBy(id: string) {
  return crew.find((c) => c.id === id);
}

export function roleLabel(id: string) {
  return ROLES.find((r) => r.id === id)?.label ?? id;
}

export function eventsForArtist(slug: string) {
  return events.filter((e) => e.artistSlug === slug);
}

export function eventsForVenue(slug: string) {
  return events.filter((e) => e.venueSlug === slug);
}

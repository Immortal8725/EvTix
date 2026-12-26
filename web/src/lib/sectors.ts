// Azantix 5-sector taxonomy: Events & Activities, Restaurants & Lounges, Services, Shops, Churches & Faith.
// Each sector has one-tap sub-categories and one tailored action. Existing Market categories
// (tickets, churches, activities, food, catering, beauty, services, fashion, goods) map onto these
// sectors, so older listings and older ?cat= links land in the right place without anyone editing them.
// Pure functions only (no "@/" imports) so node:test can load this file directly.

export type SectorSlug = "events" | "restaurants" | "services" | "shops" | "churches";

export type SectorSubcategory = { slug: string; label: string };

export type SectorIcon = "calendar" | "utensils" | "scissors" | "store" | "church";

export type Sector = {
  slug: SectorSlug;
  label: string;
  /** Short label for the pill row on phones. */
  shortLabel: string;
  icon: SectorIcon;
  /** The one tailored action shown on cards in this sector. */
  cta: string;
  subcategories: SectorSubcategory[];
};

export const SECTORS: Sector[] = [
  {
    slug: "events",
    label: "Events & Activities",
    shortLabel: "Events",
    icon: "calendar",
    cta: "Get tickets",
    subcategories: [
      { slug: "concerts-live", label: "Concerts & Live" },
      { slug: "parties-nightlife", label: "Parties & Nightlife" },
      { slug: "weddings-private", label: "Weddings & Private" },
      { slug: "activities-hangouts", label: "Activities & Hangouts" },
      { slug: "sports-fitness", label: "Sports & Fitness" },
    ],
  },
  {
    slug: "restaurants",
    label: "Restaurants & Lounges",
    shortLabel: "Restaurants",
    icon: "utensils",
    cta: "Reserve a table",
    subcategories: [
      { slug: "fine-dining", label: "Fine Dining" },
      { slug: "lounges-bars", label: "Lounges & Bars" },
      { slug: "shisanyama", label: "Shisanyama" },
      { slug: "cafes-bakeries", label: "Cafés & Bakeries" },
      { slug: "fast-casual", label: "Fast Casual" },
    ],
  },
  {
    slug: "services",
    label: "Services",
    shortLabel: "Services",
    icon: "scissors",
    cta: "Request a quote",
    subcategories: [
      { slug: "events-media", label: "Events & Media" },
      { slug: "catering-decor", label: "Catering & Decor" },
      { slug: "beauty-hair", label: "Beauty & Hair" },
      { slug: "home-everyday", label: "Home & Everyday" },
      { slug: "transport-logistics", label: "Transport & Logistics" },
    ],
  },
  {
    slug: "shops",
    label: "Shops",
    shortLabel: "Shops",
    icon: "store",
    cta: "Browse & save",
    subcategories: [
      { slug: "fashion-streetwear", label: "Fashion & Streetwear" },
      { slug: "beauty-hair", label: "Beauty & Hair" },
      { slug: "food-treats", label: "Food & Treats" },
      { slug: "tech-phones", label: "Tech & Phones" },
      { slug: "home-decor", label: "Home & Decor" },
      { slug: "event-supplies", label: "Event Supplies" },
    ],
  },
  {
    slug: "churches",
    label: "Churches & Faith",
    shortLabel: "Churches",
    icon: "church",
    cta: "RSVP / Follow",
    subcategories: [
      { slug: "sunday-services", label: "Sunday Services" },
      { slug: "worship-nights", label: "Worship Nights" },
      { slug: "conferences-crusades", label: "Conferences & Crusades" },
      { slug: "youth-young-adults", label: "Youth & Young Adults" },
      { slug: "community-outreach", label: "Community Outreach" },
    ],
  },
];

export const SECTOR_SLUGS: SectorSlug[] = SECTORS.map((s) => s.slug);

export function isSector(value: unknown): value is SectorSlug {
  return typeof value === "string" && (SECTOR_SLUGS as string[]).includes(value);
}

export function sectorBySlug(slug: string | null | undefined): Sector | null {
  return SECTORS.find((s) => s.slug === slug) ?? null;
}

export function sectorSubcategory(sector: string | null | undefined, sub: string | null | undefined): SectorSubcategory | null {
  const s = sectorBySlug(sector);
  if (!s || !sub) return null;
  return s.subcategories.find((x) => x.slug === sub) ?? null;
}

export type SectorPlacement = { sector: SectorSlug; subCategory: string | null };

function norm(v: unknown): string {
  return typeof v === "string" ? v.toLowerCase().replace(/\s+/g, " ").trim() : "";
}

function hasWord(text: string, words: readonly string[]): boolean {
  return words.some((w) => {
    if (w.length <= 3) {
      return new RegExp("(^|[^a-z0-9])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^a-z0-9]|$)").test(text);
    }
    return text.includes(w);
  });
}

const WEDDING_WORDS = ["wedding", "bridal", "lobola", "lobola celebration", "umembeso", "engagement party", "anniversary", "baby shower", "private party", "birthday"];
const SPORT_WORDS = ["sport", "sports", "rugby", "soccer", "football", "marathon", "fitness", "gym", "yoga", "bootcamp", "pilates", "padel", "cycling", "run club", "running", "hike", "hiking", "trail", "parkrun", "tournament", "netball", "cricket"];
const PARTY_WORDS = ["party", "nightlife", "club", "rooftop", "groove", "day party", "vip", "amapiano night"];
const RESTAURANT_WORDS = ["restaurant", "lounge", "bistro", "fine dining", "dining", "café", "cafe", "coffee", "bakery", "bar ", " bar", "grill", "steakhouse", "eatery", "diner", "shisanyama", "chisa nyama", "reservations", "reserve a table"];
const TRANSPORT_WORDS = ["transport", "shuttle", "logistics", "courier", "delivery service", "chauffeur", "taxi"];
const EVENT_SUPPLY_WORDS = ["event supplies", "party supplies", "party hire", "decor hire", "balloon", "tableware"];
const HOME_DECOR_WORDS = ["home decor", "home décor", "decor", "décor", "furniture", "interior", "cushion"];

/** Places an event (or fan resale ticket) in a sector and sub-category from its Market classification. */
export function placeEvent(input: {
  category: string;
  subcategory?: string | null;
  title?: string | null;
  searchText?: string | null;
  repeatRule?: string | null;
  storedSector?: string | null;
  storedSubCategory?: string | null;
}): SectorPlacement {
  if (isSector(input.storedSector)) {
    const sub = sectorSubcategory(input.storedSector, input.storedSubCategory);
    return { sector: input.storedSector, subCategory: sub ? sub.slug : null };
  }
  const text = [input.title, input.searchText].map(norm).join(" ");
  const sub = input.subcategory || "";
  if (input.category === "churches") {
    let s = "sunday-services";
    if (sub === "gospel-concerts" || hasWord(text, ["worship night", "gospel", "praise"])) s = "worship-nights";
    if (sub === "conferences-revivals" || hasWord(text, ["conference", "crusade", "revival"])) s = "conferences-crusades";
    if (hasWord(text, ["youth", "young adult", "young adults", "students"])) s = "youth-young-adults";
    else if (hasWord(text, ["outreach", "charity", "community"])) s = "community-outreach";
    if (sub === "sunday-worship" && s === "sunday-services") s = "sunday-services";
    return { sector: "churches", subCategory: s };
  }
  if (hasWord(text, WEDDING_WORDS)) return { sector: "events", subCategory: "weddings-private" };
  if (input.category === "activities") {
    if (sub === "outdoors-fitness" || hasWord(text, SPORT_WORDS)) return { sector: "events", subCategory: "sports-fitness" };
    return { sector: "events", subCategory: "activities-hangouts" };
  }
  // Tickets & Events (and anything else event-shaped).
  if (sub === "sport-campus" || hasWord(text, SPORT_WORDS)) return { sector: "events", subCategory: "sports-fitness" };
  if (sub === "nightlife-rooftops" || sub === "vip-tables" || hasWord(text, PARTY_WORDS)) return { sector: "events", subCategory: "parties-nightlife" };
  if (sub === "concerts-amapiano" || sub === "festivals" || sub === "comedy-theatre") return { sector: "events", subCategory: "concerts-live" };
  return { sector: "events", subCategory: "concerts-live" };
}

/** Places a shop/service profile in a sector and sub-category. A stored sector chosen by the owner wins. */
export function placeShop(input: {
  category: string;
  subcategory?: string | null;
  shopType?: string | null;
  name?: string | null;
  bio?: string | null;
  searchText?: string | null;
  storedSector?: string | null;
  storedSubCategory?: string | null;
}): SectorPlacement {
  const text = [input.name, input.bio, input.searchText].map(norm).join(" ");
  if (isSector(input.storedSector)) {
    const sub = sectorSubcategory(input.storedSector, input.storedSubCategory);
    return { sector: input.storedSector, subCategory: sub ? sub.slug : inferShopSub(input.storedSector, input, text) };
  }
  const type = (input.shopType || "").toUpperCase();
  const cat = input.category;
  const sub = input.subcategory || "";

  if (type === "SERVICES" || cat === "services" || cat === "beauty" || cat === "catering") {
    // Beauty product shops (PRODUCTS) belong in Shops, handled below.
    if (!(type === "PRODUCTS" && cat !== "services")) {
      const sector: SectorSlug = "services";
      return { sector, subCategory: inferShopSub(sector, input, text) };
    }
  }
  if (cat === "food" || type === "FOOD_MENU") {
    if (sub === "shisanyama-braai" || hasWord(text, ["shisanyama", "chisa nyama"])) return { sector: "restaurants", subCategory: "shisanyama" };
    if (hasWord(text, RESTAURANT_WORDS)) return { sector: "restaurants", subCategory: inferShopSub("restaurants", input, text) };
    return { sector: "shops", subCategory: "food-treats" };
  }
  if (hasWord(text, RESTAURANT_WORDS) && type !== "PRODUCTS") {
    return { sector: "restaurants", subCategory: inferShopSub("restaurants", input, text) };
  }
  return { sector: "shops", subCategory: inferShopSub("shops", input, text) };
}

function inferShopSub(
  sector: SectorSlug,
  input: { category: string; subcategory?: string | null; shopType?: string | null },
  text: string,
): string | null {
  const cat = input.category;
  const sub = input.subcategory || "";
  switch (sector) {
    case "services":
      if (hasWord(text, TRANSPORT_WORDS)) return "transport-logistics";
      if (cat === "catering") return "catering-decor";
      if (cat === "beauty") return "beauty-hair";
      if (["photography-video", "djs-live-bands", "mcs-event-crew", "printing-design"].includes(sub)) return "events-media";
      if (hasWord(text, ["dj", "photo", "photograph", "video", " mc", "master of ceremonies", "sound"])) return "events-media";
      if (hasWord(text, ["catering", "caterer", "decor", "décor"])) return "catering-decor";
      if (hasWord(text, ["barber", "salon", "braid", "nail", "lash", "makeup", "hair"])) return "beauty-hair";
      return "home-everyday";
    case "restaurants":
      if (hasWord(text, ["shisanyama", "chisa nyama", "braai"])) return "shisanyama";
      if (hasWord(text, ["lounge", "bar ", " bar", "cocktail", "pub"])) return "lounges-bars";
      if (hasWord(text, ["café", "cafe", "coffee", "bakery", "cake", "pastry"])) return "cafes-bakeries";
      if (hasWord(text, ["fine dining", "bistro", "steakhouse"])) return "fine-dining";
      return "fast-casual";
    case "shops":
      if (cat === "fashion") return "fashion-streetwear";
      if (hasWord(text, EVENT_SUPPLY_WORDS)) return "event-supplies";
      if (sub === "beauty-products" || hasWord(text, ["beauty product", "skincare", "cosmetic", "perfume", "hair product"])) return "beauty-hair";
      if (sub === "tech-accessories" || hasWord(text, ["tech", "phone", "laptop", "gadget", "electronic"])) return "tech-phones";
      if (cat === "food" || sub === "pantry-spices" || hasWord(text, ["cake", "kota", "snack", "treat", "bake"])) return "food-treats";
      if (hasWord(text, HOME_DECOR_WORDS) || sub === "gifts-hampers") return "home-decor";
      if (hasWord(text, ["fashion", "streetwear", "clothing", "sneaker", "thrift"])) return "fashion-streetwear";
      return "home-decor";
    case "churches":
      return "sunday-services";
    case "events":
      return "activities-hangouts";
  }
}

/** Older Market ?cat= values map onto a sector so shared links keep working. */
export function sectorForLegacyCategory(cat: string | null | undefined): SectorSlug | "" {
  switch ((cat || "").toLowerCase()) {
    case "tickets":
    case "activities":
      return "events";
    case "churches":
      return "churches";
    case "services":
    case "beauty":
    case "catering":
      return "services";
    case "food":
    case "fashion":
    case "goods":
      return "shops";
    default:
      return "";
  }
}

/** Reads ?sector= and ?subCategory= (also accepts ?subcategory=), falling back to an older ?cat=. */
export function parseSectorParams(src: URLSearchParams | Record<string, string | string[] | undefined>): {
  sector: SectorSlug | "";
  subCategory: string;
} {
  const read = (k: string) => {
    if (src instanceof URLSearchParams) {
      const hit = [...src.entries()].find(([key]) => key.toLowerCase() === k.toLowerCase());
      return (hit ? hit[1] : "").trim().toLowerCase();
    }
    const key = Object.keys(src).find((x) => x.toLowerCase() === k.toLowerCase());
    const v = key ? src[key] : "";
    return (Array.isArray(v) ? v[0] || "" : v || "").trim().toLowerCase();
  };
  const raw = read("sector");
  let sector: SectorSlug | "" = isSector(raw) ? raw : "";
  if (!sector) sector = sectorForLegacyCategory(read("cat"));
  const subRaw = read("subCategory");
  const subCategory = sector && sectorSubcategory(sector, subRaw) ? subRaw : "";
  return { sector, subCategory };
}

/** Card pill text, e.g. "Restaurants · Shisanyama". */
export function sectorPillLabel(p: SectorPlacement): string {
  const s = sectorBySlug(p.sector);
  if (!s) return "";
  const sub = sectorSubcategory(p.sector, p.subCategory);
  return sub ? s.shortLabel + " · " + sub.label : s.label;
}

export function sectorCta(sector: SectorSlug, kind?: "event" | "shop" | "resale"): string {
  if (sector === "events" && kind === "event") return "Get tickets";
  return sectorBySlug(sector)?.cta ?? "View";
}

// ---- Sector-first Create / List ------------------------------------------------

export type SectorCreateOption = {
  sector: SectorSlug;
  label: string;
  hint: string;
  href: string;
  icon: SectorIcon;
};

/** The 5 one-tap choices shown when someone taps Create (+) or Sell / List. */
export const SECTOR_CREATE_OPTIONS: SectorCreateOption[] = [
  { sector: "events", label: "Event or RSVP", hint: "Parties, weddings, concerts & hangouts", href: "/rsvp/new?sector=events", icon: "calendar" },
  { sector: "restaurants", label: "Restaurant or Lounge", hint: "Menus & table reservations", href: "/shops/manage?sector=restaurants", icon: "utensils" },
  { sector: "services", label: "Service", hint: "DJs, photo, beauty, catering & quotes", href: "/services/manage?sector=services", icon: "scissors" },
  { sector: "shops", label: "Shop", hint: "Fashion, food, tech & products", href: "/shops/manage?sector=shops", icon: "store" },
  { sector: "churches", label: "Church or Ministry", hint: "Sunday services & recurring gatherings", href: "/rsvp/new?sector=churches", icon: "church" },
];

/** Default backend shop type for a sector chosen in the create flow. */
export function shopTypeForSector(sector: SectorSlug | ""): "FOOD_MENU" | "SERVICES" | "PRODUCTS" | null {
  if (sector === "restaurants") return "FOOD_MENU";
  if (sector === "services") return "SERVICES";
  if (sector === "shops") return "PRODUCTS";
  return null;
}

// Canonical Azantix Market taxonomy: 9 top-level categories, their subcategories,
// deterministic classification of events and shops, category-aware filters and URL sync.
// Pure functions only (no "@/" imports) so node:test can load this file directly.

export type MarketCategorySlug = "tickets" | "food" | "catering" | "beauty" | "services" | "fashion" | "goods" | "churches" | "activities";

export type MarketIcon =
  | "ticket" | "utensils" | "chef" | "scissors" | "wrench" | "shirt" | "store" | "church" | "compass";

export type MarketSubcategory = {
  slug: string;
  label: string;
  /** Lower-case words/phrases that place a listing in this subcategory. */
  keywords: string[];
};

export type MarketCategory = {
  slug: MarketCategorySlug;
  label: string;
  icon: MarketIcon;
  blurb: string;
  subcategories: MarketSubcategory[];
};

export const MARKET_CATEGORIES: MarketCategory[] = [
  {
    slug: "tickets",
    label: "Tickets & Events",
    icon: "ticket",
    blurb: "Concerts, festivals, nightlife, comedy and sport.",
    subcategories: [
      { slug: "concerts-amapiano", label: "Concerts & Amapiano", keywords: ["concert", "amapiano", "music", "live band", "album", "gig", "piano"] },
      { slug: "festivals", label: "Festivals", keywords: ["festival", "fest", "carnival"] },
      { slug: "nightlife-rooftops", label: "Nightlife & Rooftops", keywords: ["nightlife", "rooftop", "club", "party", "lounge", "day party", "groove"] },
      { slug: "comedy-theatre", label: "Comedy & Theatre", keywords: ["comedy", "theatre", "theater", "stand-up", "standup", "show"] },
      { slug: "sport-campus", label: "Sport & Campus", keywords: ["sports", "sport", "campus", "university", "student", "rugby", "soccer", "football", "tournament", "marathon"] },
      { slug: "vip-tables", label: "VIP Tables", keywords: ["vip", "table", "bottle service", "booth"] },
    ],
  },
  {
    slug: "churches",
    label: "Churches",
    icon: "church",
    blurb: "Sunday services, gospel concerts, revivals, conferences and faith communities.",
    subcategories: [
      { slug: "sunday-worship", label: "Sunday & Worship Services", keywords: ["church", "sunday service", "worship", "fellowship", "sermon", "ministry", "pastor", "chapel", "parish", "religious"] },
      { slug: "gospel-concerts", label: "Gospel Concerts & Praise", keywords: ["gospel", "praise", "choir", "worship night", "live recording", "christian music"] },
      { slug: "conferences-revivals", label: "Conferences & Revivals", keywords: ["revival", "crusade", "conference", "women's conference", "men's conference", "prayer", "all night", "retreat"] },
      { slug: "youth-community", label: "Youth & Church Community", keywords: ["youth service", "youth camp", "sunday school", "outreach", "charity", "bible study", "cell group"] },
    ],
  },
  {
    slug: "activities",
    label: "Activities",
    icon: "compass",
    blurb: "Recurring events, fitness clubs, hikes, workshops, game nights and local outings.",
    subcategories: [
      { slug: "recurring-weekly", label: "Recurring & Weekly Events", keywords: ["recurring", "weekly", "every sunday", "every saturday", "every friday", "monthly", "regular", "club", "meetup", "run club", "quiz night", "open mic"] },
      { slug: "outdoors-fitness", label: "Outdoors, Hikes & Fitness", keywords: ["hike", "hiking", "trail", "run", "running", "marathon", "yoga", "bootcamp", "pilates", "padel", "cycling", "fitness", "wellness", "gym"] },
      { slug: "workshops-classes", label: "Workshops & Creative Classes", keywords: ["workshop", "paint and sip", "paint & sip", "pottery", "cooking class", "masterclass", "class", "seminar", "networking"] },
      { slug: "social-family", label: "Game Nights & Family Outings", keywords: ["game night", "board game", "trivia", "bowling", "picnic", "family", "kids", "market day", "craft market", "flea market", "tour", "experience"] },
    ],
  },
  {
    slug: "food",
    label: "Food & Drinks",
    icon: "utensils",
    blurb: "Shisanyama, kotas, home kitchens, cakes and platters.",
    subcategories: [
      { slug: "shisanyama-braai", label: "Shisanyama & Braai", keywords: ["shisanyama", "braai", "flame-grilled", "flame grilled", "grill", "chisa"] },
      { slug: "kota-street-food", label: "Kota & Street Food", keywords: ["kota", "street food", "bunny chow", "vetkoek", "sphatlo", "magwinya"] },
      { slug: "home-kitchens-meals", label: "Home Kitchens & Meals", keywords: ["home kitchen", "home-cooked", "meal", "lunch", "dinner", "pap", "mogodu"] },
      { slug: "cakes-bakery", label: "Cakes & Bakery", keywords: ["cake", "bakery", "cupcake", "pastry", "baking", "bakes"] },
      { slug: "platters-drinks", label: "Platters & Drinks", keywords: ["platter", "drinks", "juice", "smoothie", "cocktail", "snacks"] },
    ],
  },
  {
    slug: "catering",
    label: "Catering & Event Backup",
    icon: "chef",
    blurb: "Event catering, urgent backup, mobile bars, decor and hire.",
    subcategories: [
      { slug: "full-event-catering", label: "Full Event Catering", keywords: ["catering", "caterer", "buffet", "corporate"] },
      { slug: "urgent-backup", label: "Urgent Backup", keywords: ["urgent", "backup", "emergency", "rescue", "same-day", "same day", "3-hour", "3h"] },
      { slug: "mobile-bars", label: "Mobile Bars", keywords: ["mobile bar", "bar service", "bartender", "cocktail bar"] },
      { slug: "decor", label: "Decor", keywords: ["decor", "décor", "styling", "balloons", "flowers"] },
      { slug: "tents-sound-hire", label: "Tents & Sound Hire", keywords: ["tent", "marquee", "sound hire", "pa system", "staging", "chairs", "equipment hire"] },
    ],
  },
  {
    slug: "beauty",
    label: "Beauty & Grooming",
    icon: "scissors",
    blurb: "Barbers, salons, braids, nails, lashes and makeup.",
    subcategories: [
      { slug: "barbers", label: "Barbers", keywords: ["barber", "fade", "haircut", "beard", "grooming"] },
      { slug: "hair-salons-braiding", label: "Hair Salons & Braiding", keywords: ["salon", "braid", "braiding", "weave", "wig", "locs", "hair"] },
      { slug: "nails-lashes", label: "Nails & Lashes", keywords: ["nail", "lash", "lashes", "manicure", "pedicure"] },
      { slug: "event-bridal-makeup", label: "Event & Bridal Makeup", keywords: ["makeup", "make-up", "bridal", "mua", "glam"] },
    ],
  },
  {
    slug: "services",
    label: "Skills & Services",
    icon: "wrench",
    blurb: "Tailoring, photo & video, DJs, MCs, printing and trades.",
    subcategories: [
      { slug: "sewing-tailoring", label: "Sewing & Tailoring", keywords: ["sew", "tailor", "alteration", "hemming", "dressmak"] },
      { slug: "photography-video", label: "Photography & Video", keywords: ["photo", "photograph", "videograph", "video", "drone"] },
      { slug: "djs-live-bands", label: "DJs & Live Bands", keywords: ["dj", "disc jockey", "live band", "band hire"] },
      { slug: "mcs-event-crew", label: "MCs & Event Crew", keywords: ["mc", "master of ceremonies", "host", "crew", "usher", "security"] },
      { slug: "printing-design", label: "Printing & Design", keywords: ["print", "design", "flyer", "branding", "graphic"] },
      { slug: "general-trades", label: "General Trades", keywords: ["plumb", "electric", "handyman", "repair", "cleaning", "garden", "trade"] },
    ],
  },
  {
    slug: "fashion",
    label: "Fashion & Merch",
    icon: "shirt",
    blurb: "Event merch, streetwear, traditional wear and thrift.",
    subcategories: [
      { slug: "event-merch-streetwear", label: "Event Merch & Streetwear", keywords: ["merch", "streetwear", "hoodie", "t-shirt", "tee", "cap"] },
      { slug: "custom-traditional-wear", label: "Custom & Traditional Wear", keywords: ["traditional", "custom wear", "shweshwe", "attire", "outfit", "dress"] },
      { slug: "sneakers-accessories", label: "Sneakers & Accessories", keywords: ["sneaker", "shoe", "kicks", "bag", "jewellery", "jewelry", "accessor"] },
      { slug: "preloved-thrift", label: "Preloved / Thrift", keywords: ["preloved", "pre-loved", "thrift", "second hand", "second-hand", "vintage"] },
    ],
  },
  {
    slug: "goods",
    label: "Local Shops & Goods",
    icon: "store",
    blurb: "Gifts, beauty products, tech, pantry goods and campus essentials.",
    subcategories: [
      { slug: "gifts-hampers", label: "Gifts & Hampers", keywords: ["gift", "hamper", "flowers", "present"] },
      { slug: "beauty-products", label: "Beauty Products", keywords: ["beauty product", "skincare", "skin care", "cosmetic", "perfume", "hair product", "weave bundle"] },
      { slug: "tech-accessories", label: "Tech & Accessories", keywords: ["tech", "phone", "charger", "earphone", "laptop", "gadget", "electronic"] },
      { slug: "pantry-spices", label: "Pantry & Spices", keywords: ["pantry", "spice", "grocery", "sauce", "atchar", "dried"] },
      { slug: "campus-essentials", label: "Campus Essentials", keywords: ["campus", "stationery", "student", "textbook", "nsfas"] },
    ],
  },
];

export const MARKET_CATEGORY_SLUGS: MarketCategorySlug[] = MARKET_CATEGORIES.map((c) => c.slug);

export function isMarketCategory(value: unknown): value is MarketCategorySlug {
  return typeof value === "string" && (MARKET_CATEGORY_SLUGS as string[]).includes(value);
}

export function marketCategory(slug: string | null | undefined): MarketCategory | null {
  return MARKET_CATEGORIES.find((c) => c.slug === slug) ?? null;
}

export function marketSubcategory(cat: string | null | undefined, sub: string | null | undefined): MarketSubcategory | null {
  const c = marketCategory(cat);
  if (!c || !sub) return null;
  return c.subcategories.find((s) => s.slug === sub) ?? null;
}

/** Top-level Market categories that hold events (and fan resale of those events). */
export const EVENT_MARKET_CATEGORIES: MarketCategorySlug[] = ["tickets", "churches", "activities"];

/** Which categories may offer a subcategory: used by the shop manager pickers. Event categories (Tickets, Churches, Activities) are left out. */
export const SHOP_MARKET_CATEGORIES = MARKET_CATEGORIES.filter((c) => !EVENT_MARKET_CATEGORIES.includes(c.slug));

// ---- Classification ---------------------------------------------------------

export type MarketClassification = {
  category: MarketCategorySlug;
  /** Best-matching subcategory, or null when nothing specific matched. */
  subcategory: string | null;
  /** Every subcategory whose keywords matched, in taxonomy order. */
  tags: string[];
};

export type MarketEventInput = {
  title?: string | null;
  category?: string | null;
  venueName?: string | null;
  description?: string | null;
  /** Repeat rule from the organiser ("none" or empty when the event happens once). */
  repeatRule?: string | null;
  /** "drop_in" for drop-in activities (services, choir practice, social sport, community meetups). */
  listingType?: string | null;
  /** Optional activity label set by the organiser. */
  activity?: string | null;
};

export type MarketShopInput = {
  shopType?: string | null;
  name?: string | null;
  bio?: string | null;
  tagline?: string | null;
  category?: string | null;
  urgentAvailable?: boolean | null;
  urgentBackupAvailable?: boolean | null;
  items?: { category?: string | null; name?: string | null; description?: string | null }[] | null;
};

function norm(v: unknown): string {
  return typeof v === "string" ? v.toLowerCase().replace(/\s+/g, " ").trim() : "";
}

function hasKeyword(text: string, keyword: string): boolean {
  if (keyword.length <= 3) {
    // Short words such as "dj", "mc" or "tee" must match whole words only.
    return new RegExp(`(^|[^a-z0-9])${keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(text);
  }
  return text.includes(keyword);
}

function matchedSubs(cat: MarketCategory, text: string): string[] {
  return cat.subcategories.filter((s) => s.keywords.some((k) => hasKeyword(text, k))).map((s) => s.slug);
}

/**
 * Church, gospel and faith keywords that move an event into Churches even when the organiser
 * picked another category. Kept deliberately specific so ordinary events stay in Tickets & Events.
 */
const CHURCH_EVENT_WORDS = [
  "religious", "church", "gospel", "worship", "praise", "revival", "crusade", "sermon", "pastor", "chapel", "parish",
  "fellowship", "ministry", "choir", "christian", "bible", "sunday service", "sunday school", "prayer", "faith community",
];

/** True when an event belongs to the Churches category: organiser category "religious" or church/gospel keywords. */
export function isChurchEvent(e: MarketEventInput): boolean {
  if (norm(e.category) === "religious") return true;
  const text = [e.title, e.category, e.venueName, e.description].map(norm).join(" ");
  return CHURCH_EVENT_WORDS.some((k) => hasKeyword(text, k));
}

/**
 * Activity signals that move an event into Activities. Broad subcategory words such as "club",
 * "class", "tour", "experience", "family" or "regular" still tag listings inside Activities, but do
 * not pull ordinary ticketed events (club nights, tours, theatre) out of Tickets & Events.
 */
const ACTIVITY_EVENT_WORDS = [
  "recurring", "weekly", "every sunday", "every saturday", "every friday", "every week", "monthly", "meetup", "meet-up",
  "run club", "running club", "book club", "quiz night", "open mic",
  "hike", "hiking", "trail", "trail run", "parkrun", "yoga", "bootcamp", "boot camp", "pilates", "padel", "cycling", "fitness", "wellness",
  "workshop", "paint and sip", "paint & sip", "pottery", "cooking class", "masterclass", "seminar", "networking",
  "game night", "board game", "trivia", "bowling", "picnic", "market day", "craft market", "flea market", "family fun day", "kids",
];

/** True when the organiser set the event to repeat (daily, weekly, monthly, ...). */
export function isRecurringEvent(e: MarketEventInput): boolean {
  const rule = norm(e.repeatRule);
  return !!rule && rule !== "none";
}

/** True when a non-church event belongs to Activities: it repeats, is a drop-in activity, or uses activity keywords. */
export function isActivityEvent(e: MarketEventInput): boolean {
  if (isRecurringEvent(e) || norm(e.listingType) === "drop_in") return true;
  const text = [e.title, e.category, e.venueName, e.description, e.activity].map(norm).join(" ");
  return ACTIVITY_EVENT_WORDS.some((k) => hasKeyword(text, k));
}

/**
 * Events are Tickets & Events listings with a matching subcategory, except:
 * - church, gospel and religious events (including recurring weekly services), listed under Churches;
 * - recurring events, drop-in activities and activity listings, listed under Activities.
 */
export function classifyEvent(e: MarketEventInput): MarketClassification {
  const cat = norm(e.category);
  const text = [e.title, e.category, e.venueName, e.description].map(norm).join(" ");
  if (isChurchEvent(e)) {
    const churches = marketCategory("churches")!;
    const tags = matchedSubs(churches, text);
    // The organiser category "religious" matches Sunday & Worship Services; prefer a more specific
    // church subcategory (gospel, revival, youth) when its own keywords matched.
    const primary = tags.find((t) => t !== "sunday-worship") ?? tags[0] ?? "sunday-worship";
    return { category: "churches", subcategory: primary, tags: tags.length ? tags : [primary] };
  }
  if (isActivityEvent(e)) {
    const activities = marketCategory("activities")!;
    const activityText = [text, e.activity].map(norm).join(" ");
    let tags = matchedSubs(activities, activityText);
    const recurring = isRecurringEvent(e) || norm(e.listingType) === "drop_in";
    if (recurring && !tags.includes("recurring-weekly")) tags = ["recurring-weekly", ...tags];
    // A repeating event leads with "Recurring & Weekly Events"; otherwise use the first matched subcategory.
    const primary = recurring ? "recurring-weekly" : tags[0] ?? "recurring-weekly";
    if (!tags.includes(primary)) tags = [primary, ...tags];
    return { category: "activities", subcategory: primary, tags };
  }
  const tickets = marketCategory("tickets")!;
  const tags = matchedSubs(tickets, text);
  const byCategory: Record<string, string> = {
    nightlife: "nightlife-rooftops",
    music: "concerts-amapiano",
    sports: "sport-campus",
  };
  let primary: string | null = null;
  // A VIP mention is the most specific signal; otherwise trust the organiser's own category.
  if (tags.includes("vip-tables")) primary = "vip-tables";
  else if (tags.includes("festivals")) primary = "festivals";
  else if (byCategory[cat]) primary = byCategory[cat];
  else primary = tags.find((t) => t !== "vip-tables") ?? null;
  const ordered = primary ? [primary, ...tags.filter((t) => t !== primary)] : tags;
  return { category: "tickets", subcategory: primary, tags: ordered };
}

function shopText(s: MarketShopInput): string {
  const items = (s.items ?? []).flatMap((i) => [i.category, i.name, i.description]);
  return [s.name, s.bio, s.tagline, s.category, ...items].map(norm).join(" ");
}

/** Picks one primary Market category for a shop, plus matching subcategory tags. */
export function classifyShop(s: MarketShopInput): MarketClassification {
  const type = (s.shopType || "").toUpperCase();
  const text = shopText(s);
  const urgent = !!(s.urgentAvailable || s.urgentBackupAvailable);

  const scores = new Map<MarketCategorySlug, number>();
  const add = (slug: MarketCategorySlug, n: number) => scores.set(slug, (scores.get(slug) ?? 0) + n);

  if (type === "CATERING") add("catering", 3);
  if (type === "FOOD_MENU") add("food", 3);
  if (type === "SERVICES") add("services", 2);
  if (type === "PRODUCTS") add("goods", 2);

  for (const c of SHOP_MARKET_CATEGORIES) {
    // Each matched subcategory counts double, so clear keyword evidence outweighs the shop-type bias.
    const hits = 2 * c.subcategories.reduce((n, sub) => n + (sub.keywords.some((k) => hasKeyword(text, k)) ? 1 : 0), 0);
    if (hits) add(c.slug, hits);
  }
  // Beauty is a kind of service; only count it when beauty words appear.

  // Fixed tie-break order keeps classification deterministic.
  const order: MarketCategorySlug[] = ["catering", "food", "beauty", "fashion", "services", "goods"];
  let best: MarketCategorySlug = type === "CATERING" ? "catering" : type === "FOOD_MENU" ? "food" : type === "PRODUCTS" ? "goods" : "services";
  let bestScore = -1;
  for (const slug of order) {
    const score = scores.get(slug) ?? 0;
    // Keyword evidence can move a shop, but a SERVICES shop only becomes beauty/fashion with real hits.
    if (score > bestScore && score > 0) {
      best = slug;
      bestScore = score;
    }
  }
  if (type === "CATERING" && best !== "catering" && (scores.get("catering") ?? 0) >= (scores.get(best) ?? 0)) best = "catering";

  const cat = marketCategory(best)!;
  let tags = matchedSubs(cat, text);
  if (best === "catering" && urgent && !tags.includes("urgent-backup")) tags = ["urgent-backup", ...tags];
  const subcategory = tags[0] ?? (best === "catering" ? "full-event-catering" : null);
  if (subcategory && !tags.includes(subcategory)) tags = [subcategory, ...tags];
  return { category: best, subcategory, tags };
}

// ---- Unified listings --------------------------------------------------------

export type MarketListing = {
  kind: "event" | "shop" | "resale";
  id: string;
  href: string;
  title: string;
  blurb: string;
  imageUrl?: string | null;
  city: string;
  /** Price in rand (not cents). Null when unknown. */
  priceZar: number | null;
  pricePrefix: string;
  ratingAvg?: number | null;
  ratingCount?: number | null;
  /** Admin-controlled Verified badge (V85) for shop listings. */
  isVerified?: boolean;
  startDateTime?: string | null;
  urgent: boolean;
  urgentText?: string | null;
  maxGuests?: number | null;
  hasAddons?: boolean;
  houseCall?: boolean;
  preloved?: boolean;
  category: MarketCategorySlug;
  subcategory: string | null;
  tags: string[];
  searchText: string;
  isPreviewSample?: boolean;
  /** Shop owner's @handle, used by the one-tap Message Seller action. */
  sellerHandle?: string | null;
  sellerName?: string | null;
};

export type MarketEventSource = MarketEventInput & {
  id: string;
  slug: string;
  title: string;
  city?: string | null;
  startDateTime?: string | null;
  bannerImageUrl?: string | null;
  fromPrice?: number | null;
  interestedCount?: number | null;
  averageRating?: number | null;
  ratingCount?: number | null;
};

export type MarketShopSource = MarketShopInput & {
  id: string;
  slug: string;
  name: string;
  city?: string | null;
  serviceAreas?: string | null;
  coverUrl?: string | null;
  logoUrl?: string | null;
  ratingAvg?: number | null;
  ratingCount?: number | null;
  isVerified?: boolean;
  minPriceCents?: number | null;
  maxGuests?: number | null;
  urgentMaxGuests?: number | null;
  urgentLeadTimeHours?: number | null;
  isPreviewSample?: boolean;
  ownerHandle?: string | null;
  ownerName?: string | null;
};

const HOUSE_CALL_WORDS = ["house call", "house-call", "housecall", "mobile", "home visit", "we come to you", "call-out", "call out", "on location"];

export function eventToListing(e: MarketEventSource): MarketListing {
  const c = classifyEvent(e);
  return {
    kind: "event",
    id: "event-" + e.id,
    href: "/events/" + encodeURIComponent(e.slug),
    title: e.title,
    blurb: [e.venueName, e.city].filter(Boolean).join(", "),
    imageUrl: e.bannerImageUrl ?? null,
    city: e.city ?? "",
    priceZar: typeof e.fromPrice === "number" && Number.isFinite(e.fromPrice) ? e.fromPrice : null,
    pricePrefix: e.fromPrice === 0 ? "" : "From ",
    ratingAvg: e.averageRating ?? null,
    ratingCount: e.ratingCount ?? null,
    startDateTime: e.startDateTime ?? null,
    urgent: false,
    category: c.category,
    subcategory: c.subcategory,
    tags: c.tags,
    searchText: [e.title, e.category, e.venueName, e.city].map(norm).join(" "),
  };
}

export function shopToListing(s: MarketShopSource): MarketListing {
  const c = classifyShop(s);
  const text = [shopText(s), s.serviceAreas].map(norm).join(" ");
  const items = s.items ?? [];
  return {
    kind: "shop",
    id: "shop-" + s.id,
    href: "/shops/" + encodeURIComponent(s.slug),
    title: s.name,
    blurb: s.bio ?? "",
    imageUrl: s.coverUrl || s.logoUrl || null,
    city: s.city ?? "",
    priceZar: s.minPriceCents != null ? s.minPriceCents / 100 : null,
    pricePrefix: "From ",
    ratingAvg: s.ratingAvg ?? null,
    ratingCount: s.ratingCount ?? null,
    isVerified: s.isVerified === true,
    urgent: !!(s.urgentAvailable || s.urgentBackupAvailable),
    maxGuests: Math.max(s.maxGuests ?? 0, s.urgentMaxGuests ?? 0) || null,
    hasAddons: items.some((i) => Array.isArray((i as { addons?: unknown[] }).addons) && ((i as { addons?: unknown[] }).addons?.length ?? 0) > 0)
      || /add-?ons?|customi[sz]/.test(text),
    houseCall: HOUSE_CALL_WORDS.some((w) => text.includes(w)),
    preloved: /pre-?loved|thrift|second[- ]hand|vintage/.test(text),
    category: c.category,
    subcategory: c.subcategory,
    tags: c.tags,
    searchText: [s.name, s.bio, s.tagline, s.city, s.serviceAreas, s.shopType].map(norm).join(" "),
    isPreviewSample: s.isPreviewSample,
    sellerHandle: s.ownerHandle ?? null,
    sellerName: s.ownerName ?? null,
  };
}

// ---- Filters -----------------------------------------------------------------

export type MarketWhen = "any" | "weekend" | "week";
export type MarketCondition = "any" | "new" | "preloved";

export type MarketFilters = {
  cat: MarketCategorySlug | "";
  sub: string;
  q: string;
  city: string;
  when: MarketWhen;
  maxPrice: number | null;
  addons: boolean;
  guests: number | null;
  urgent: boolean;
  houseCall: boolean;
  budget: boolean;
  rated: boolean;
  condition: MarketCondition;
};

export const EMPTY_MARKET_FILTERS: MarketFilters = {
  cat: "", sub: "", q: "", city: "", when: "any", maxPrice: null, addons: false,
  guests: null, urgent: false, houseCall: false, budget: false, rated: false, condition: "any",
};

export type SmartFilterKey = "when" | "maxPrice" | "addons" | "guests" | "urgent" | "houseCall" | "budget" | "rated" | "condition" | "nearby";

/** Which smart filters make sense for the active category. */
export function smartFiltersFor(cat: MarketCategorySlug | ""): SmartFilterKey[] {
  switch (cat) {
    case "tickets":
    case "churches":
    case "activities": return ["when", "maxPrice"];
    case "food": return ["addons"];
    case "catering": return ["guests", "urgent"];
    case "beauty":
    case "services": return ["houseCall", "budget", "rated"];
    case "fashion":
    case "goods": return ["condition", "nearby"];
    default: return [];
  }
}

export const GUEST_CAPACITY_OPTIONS = [50, 150, 300];
/** Beauty & services priced at or under this count as budget-friendly. */
export const BUDGET_MAX_ZAR = 250;

const SAST_OFFSET_MS = 2 * 60 * 60 * 1000;

/** Start/end (UTC ms) of "this weekend" and "this week" in South African time. Week ends Sunday 23:59:59. */
export function dateWindow(when: MarketWhen, now: Date = new Date()): { start: number; end: number } | null {
  if (when === "any") return null;
  const local = new Date(now.getTime() + SAST_OFFSET_MS);
  const day = local.getUTCDay(); // 0 = Sunday
  const midnightLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const daysToSunday = day === 0 ? 0 : 7 - day;
  const endOfSunday = midnightLocal + (daysToSunday + 1) * 86400000 - 1 - SAST_OFFSET_MS;
  if (when === "week") return { start: now.getTime(), end: endOfSunday };
  // Weekend: Friday 00:00 to Sunday 23:59 SAST (already under way on Sat/Sun).
  const daysToFriday = day === 0 || day === 6 || day === 5 ? 0 : 5 - day;
  const fridayStart = day === 6 ? midnightLocal - 86400000 : day === 0 ? midnightLocal - 2 * 86400000 : midnightLocal + daysToFriday * 86400000;
  return { start: Math.max(now.getTime(), fridayStart - SAST_OFFSET_MS), end: endOfSunday };
}

export function filterMarketListings(listings: MarketListing[], f: MarketFilters, now: Date = new Date()): MarketListing[] {
  const words = norm(f.q).split(" ").filter(Boolean);
  const city = norm(f.city);
  const smart = new Set(smartFiltersFor(f.cat));
  const window = smart.has("when") ? dateWindow(f.when, now) : null;

  return listings.filter((l) => {
    if (f.cat && l.category !== f.cat) return false;
    if (f.cat && f.sub && !(l.subcategory === f.sub || l.tags.includes(f.sub))) return false;
    if (city && !norm(l.city).includes(city) && !l.searchText.includes(city)) return false;
    if (words.length && !words.every((w) => (l.searchText + " " + norm(l.title)).includes(w))) return false;

    if (window) {
      if (l.kind !== "event" || !l.startDateTime) return false;
      const t = new Date(l.startDateTime).getTime();
      if (Number.isNaN(t) || t < window.start || t > window.end) return false;
    }
    if (smart.has("maxPrice") && f.maxPrice != null && (l.priceZar == null || l.priceZar > f.maxPrice)) return false;
    if (smart.has("addons") && f.addons && !l.hasAddons) return false;
    if (smart.has("guests") && f.guests != null && (l.maxGuests == null || l.maxGuests < f.guests)) return false;
    if (smart.has("urgent") && f.urgent && !l.urgent) return false;
    if (smart.has("houseCall") && f.houseCall && !l.houseCall) return false;
    if (smart.has("budget") && f.budget && (l.priceZar == null || l.priceZar > BUDGET_MAX_ZAR)) return false;
    if (smart.has("rated") && f.rated && (l.ratingAvg == null || l.ratingAvg < 4)) return false;
    if (smart.has("condition") && f.condition !== "any") {
      if (f.condition === "preloved" ? !l.preloved : !!l.preloved) return false;
    }
    return true;
  });
}

/** Counts per top-level category (after search/city, before the category choice). */
export function marketCategoryCounts(listings: MarketListing[], f: MarketFilters, now: Date = new Date()): Record<string, number> {
  const base = filterMarketListings(listings, { ...EMPTY_MARKET_FILTERS, q: f.q, city: f.city }, now);
  const out: Record<string, number> = { all: base.length };
  for (const slug of MARKET_CATEGORY_SLUGS) out[slug] = base.filter((l) => l.category === slug).length;
  return out;
}

// ---- URL sync ----------------------------------------------------------------

type ParamSource = URLSearchParams | Record<string, string | string[] | undefined>;

function readParam(src: ParamSource, key: string): string {
  if (src instanceof URLSearchParams) return src.get(key) ?? "";
  const v = src[key];
  return typeof v === "string" ? v : Array.isArray(v) ? v[0] ?? "" : "";
}

export function parseMarketParams(src: ParamSource): MarketFilters {
  const catRaw = readParam(src, "cat").toLowerCase();
  const cat: MarketCategorySlug | "" = isMarketCategory(catRaw) ? catRaw : "";
  const subRaw = readParam(src, "sub").toLowerCase();
  const sub = cat && marketSubcategory(cat, subRaw) ? subRaw : "";
  const whenRaw = readParam(src, "when");
  const max = Number(readParam(src, "max"));
  const guests = Number(readParam(src, "guests"));
  const cond = readParam(src, "condition");
  const on = (k: string) => readParam(src, k) === "1";
  return {
    cat,
    sub,
    q: readParam(src, "q").slice(0, 140),
    city: readParam(src, "city").slice(0, 80),
    when: whenRaw === "weekend" || whenRaw === "week" ? whenRaw : "any",
    maxPrice: readParam(src, "max") && Number.isFinite(max) && max >= 0 ? max : null,
    addons: on("addons"),
    guests: GUEST_CAPACITY_OPTIONS.includes(guests) ? guests : null,
    urgent: on("urgent"),
    houseCall: on("mobile"),
    budget: on("budget"),
    rated: on("rated"),
    condition: cond === "new" || cond === "preloved" ? cond : "any",
  };
}

/** Builds the shareable query string; defaults are left out so URLs stay short. */
export function marketParamsToQuery(f: MarketFilters, extra: Record<string, string> = {}): string {
  const sp = new URLSearchParams();
  if (f.cat) sp.set("cat", f.cat);
  if (f.cat && f.sub) sp.set("sub", f.sub);
  if (f.q.trim()) sp.set("q", f.q.trim());
  if (f.city.trim()) sp.set("city", f.city.trim());
  const smart = new Set(smartFiltersFor(f.cat));
  if (smart.has("when") && f.when !== "any") sp.set("when", f.when);
  if (smart.has("maxPrice") && f.maxPrice != null) sp.set("max", String(f.maxPrice));
  if (smart.has("addons") && f.addons) sp.set("addons", "1");
  if (smart.has("guests") && f.guests != null) sp.set("guests", String(f.guests));
  if (smart.has("urgent") && f.urgent) sp.set("urgent", "1");
  if (smart.has("houseCall") && f.houseCall) sp.set("mobile", "1");
  if (smart.has("budget") && f.budget) sp.set("budget", "1");
  if (smart.has("rated") && f.rated) sp.set("rated", "1");
  if (smart.has("condition") && f.condition !== "any") sp.set("condition", f.condition);
  for (const [k, v] of Object.entries(extra)) if (v) sp.set(k, v);
  const s = sp.toString();
  return s ? "?" + s : "";
}

export function marketHref(f: Partial<MarketFilters>, extra: Record<string, string> = {}): string {
  return "/market" + marketParamsToQuery({ ...EMPTY_MARKET_FILTERS, ...f }, extra);
}

/** Clears the smart filters and subcategory but keeps category, search and city. */
export function resetSmartFilters(f: MarketFilters): MarketFilters {
  return { ...EMPTY_MARKET_FILTERS, cat: f.cat, q: f.q, city: f.city };
}

// ---- Shop manager helpers ----------------------------------------------------

const ITEM_SEP = " · ";

/** Stored in the existing item "category" text field, e.g. "Beauty & Grooming · Barbers". */
export function formatItemMarketCategory(cat: MarketCategorySlug, sub: string): string {
  const c = marketCategory(cat);
  const s = marketSubcategory(cat, sub);
  if (!c) return "";
  return s ? c.label + ITEM_SEP + s.label : c.label;
}

/** Reads a saved item category back into the taxonomy, or null when it is custom text. */
export function parseItemMarketCategory(value: string | null | undefined): { cat: MarketCategorySlug; sub: string } | null {
  const v = (value ?? "").trim();
  if (!v) return null;
  for (const c of SHOP_MARKET_CATEGORIES) {
    if (v === c.label) return { cat: c.slug, sub: "" };
    if (v.startsWith(c.label + ITEM_SEP)) {
      const rest = v.slice(c.label.length + ITEM_SEP.length);
      const s = c.subcategories.find((x) => x.label === rest);
      return { cat: c.slug, sub: s ? s.slug : "" };
    }
  }
  return null;
}

/** Sensible default Market category for a shop, based on its shop type. */
export function defaultMarketCategoryForShopType(shopType: string | null | undefined): MarketCategorySlug {
  switch ((shopType || "").toUpperCase()) {
    case "CATERING": return "catering";
    case "FOOD_MENU": return "food";
    case "PRODUCTS": return "goods";
    default: return "services";
  }
}

// ---- Fan resale tickets ------------------------------------------------------

export type MarketResaleSource = {
  id: string;
  status?: string | null;
  askingPrice?: number | null;
  ticketType?: string | null;
  event: {
    id: string;
    title: string;
    slug?: string | null;
    venueName?: string | null;
    city?: string | null;
    startDateTime?: string | null;
    bannerImageUrl?: string | null;
  };
};

/** A fan resale ticket becomes a Tickets listing that opens its /resale detail page. */
export function resaleToListing(r: MarketResaleSource): MarketListing {
  const c = classifyEvent({ title: r.event.title, venueName: r.event.venueName });
  const price = typeof r.askingPrice === "number" && Number.isFinite(r.askingPrice) ? r.askingPrice : null;
  return {
    kind: "resale",
    id: "resale-" + r.id,
    href: "/resale/" + encodeURIComponent(r.id),
    title: r.event.title,
    blurb: [r.ticketType, r.event.venueName].filter(Boolean).join(" · "),
    imageUrl: r.event.bannerImageUrl ?? null,
    city: r.event.city ?? "",
    priceZar: price,
    pricePrefix: "",
    startDateTime: r.event.startDateTime ?? null,
    urgent: false,
    // Fan resale follows the event: Churches or Activities when the event is classified there, otherwise Tickets.
    category: c.category,
    subcategory: c.subcategory,
    tags: c.tags,
    searchText: [r.event.title, r.ticketType, r.event.venueName, r.event.city, "resale"].map(norm).join(" "),
  };
}

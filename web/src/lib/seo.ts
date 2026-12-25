// Search helpers: canonical origin, Event structured data, landing pages, weekly pages and the sitemap list.
// Pure functions only (no "@/" imports) so node:test can load this file directly.
import { BLOCKED_PATHS } from "./private-paths";

/** The one public origin search engines should see. The apex redirects here. */
export const CANONICAL_ORIGIN = "https://www.azantix.co.za";

/** NEXT_PUBLIC_SITE_URL wins; the bare apex is promoted to www so canonicals never point at a redirect. */
export function canonicalOrigin(env = process.env.NEXT_PUBLIC_SITE_URL) {
  const raw = (env || CANONICAL_ORIGIN).trim().replace(/\/+$/, "");
  return raw.replace(/^https?:\/\/azantix\.co\.za$/i, CANONICAL_ORIGIN);
}

export function absUrl(path: string, origin = canonicalOrigin()) {
  if (/^https?:\/\//i.test(path)) return path;
  return `${origin}${path.startsWith("/") ? path : `/${path}`}`;
}

export type SeoTicketType = { name: string; price: number | string; soldOut?: boolean; quantityAvailable?: number };
export type SeoEvent = {
  slug: string;
  title: string;
  description?: string;
  category?: string;
  bannerImageUrl?: string;
  startDateTime: string;
  endDateTime?: string;
  venueName?: string;
  venueAddress?: string;
  city?: string;
  country?: string;
  currency?: string;
  campus?: string;
  status?: string;
  soldOut?: boolean;
  ticketTypes?: SeoTicketType[];
  organizer?: { businessName: string; slug?: string };
  listingType?: string | null;
  externalTicketUrl?: string | null;
  /** Coordinates exist only when a real pin or geocoded venue sits behind them. Never a city-centre guess. */
  lat?: number | null;
  lng?: number | null;
  geoSource?: string | null;
};

const SAST_MS = 2 * 60 * 60 * 1000;

/** ISO 8601 in South African time with an explicit +02:00 offset (SA has no daylight saving). */
export function sastIso(iso: string) {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return iso;
  return new Date(t + SAST_MS).toISOString().replace(/\.\d{3}Z$/, "+02:00");
}

export function isSouthAfrican(e: { country?: string }) {
  return (e.country || "ZA").toUpperCase() === "ZA";
}

/** Still worth showing: not ended (or not started when there is no end), and not withdrawn. */
export function isUpcoming(e: SeoEvent, now = new Date()) {
  const end = new Date(e.endDateTime || e.startDateTime).getTime();
  return !Number.isNaN(end) && end >= now.getTime();
}

export function isPast(e: SeoEvent, now = new Date()) {
  return !isUpcoming(e, now);
}

/** Only live, South African, upcoming events go to search engines. Cancelled and taken-down events stay out. */
export function isListable(e: SeoEvent, now = new Date()) {
  const status = e.status || "published";
  return status === "published" && isSouthAfrican(e) && isUpcoming(e, now);
}

/** Pages that should never be indexed at all. */
export function shouldNoindex(e: SeoEvent) {
  const status = e.status || "published";
  return status !== "published" && status !== "cancelled";
}

const SAST_TZ = "Africa/Johannesburg";

/** "29 Nov 2026" in South African time, whatever zone the server runs in. */
export function sastDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-ZA", { day: "numeric", month: "short", year: "numeric", timeZone: SAST_TZ }).format(d).replace(/\./g, "");
}

/** "Sun, 29 Nov 2026, 04:00" in South African time. */
export function sastDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const date = new Intl.DateTimeFormat("en-ZA", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: SAST_TZ }).format(d).replace(/\./g, "");
  const time = new Intl.DateTimeFormat("en-ZA", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: SAST_TZ }).format(d);
  return `${date.replace(/^(\w{3}) /, "$1, ")}, ${time}`;
}

/** "{Event} tickets – {date}, {city} | Azantix". The brand tail is dropped when the title would run past ~65 characters. */
export function eventTitle(e: Pick<SeoEvent, "title" | "venueName" | "city"> & { startDateTime?: string }) {
  const date = e.startDateTime ? sastDate(e.startDateTime) : "";
  const where = [date, (e.city || "").trim() || (e.venueName || "").trim()].filter(Boolean).join(", ");
  const head = where ? `${e.title} tickets – ${where}` : `${e.title} tickets`;
  return head.length > 65 ? head : `${head} | Azantix`;
}

function rand(n: number, currency: string) {
  const sym = currency === "ZAR" ? "R" : `${currency} `;
  return `${sym}${Number.isInteger(n) ? n : n.toFixed(2)}`;
}

function clip(t: string, max: number) {
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ") > max * 0.6 ? cut.lastIndexOf(" ") : cut.length).replace(/[\s,.;:–-]+$/, "")}…`;
}

/** Meta description: what, when, where, price, then a taste of the organiser's own words. Max 160 characters. */
export function eventDescription(e: SeoEvent, now = new Date()) {
  const when = sastDateTime(e.startDateTime);
  const where = [e.venueName, e.city].filter((s) => s && s.trim()).join(", ");
  const external = e.listingType === "external";
  const prices = external ? [] : (e.ticketTypes || []).filter((t) => !t.soldOut).map((t) => Number(t.price)).filter((n) => !Number.isNaN(n));
  const from = prices.length ? Math.min(...prices) : null;
  let price = "";
  if (isPast(e, now)) price = "This event has already taken place.";
  else if (e.status === "cancelled") price = "This event was cancelled.";
  else if (external) price = "Tickets are sold by the organiser.";
  else if (e.listingType === "drop_in") price = "No tickets needed.";
  else if (e.soldOut) price = "Sold out.";
  else if (from != null) price = from === 0 ? "Free entry." : `Tickets from ${rand(from, e.currency || "ZAR")}.`;
  const lead = [when && where ? `${when} at ${where}.` : when ? `${when}.` : where ? `${where}.` : "", price].filter(Boolean).join(" ");
  const room = 160 - lead.length - 1;
  const taste = room >= 40 ? clip(cleanText(e.description, 400), room) : "";
  return [lead, taste].filter(Boolean).join(" ");
}

function cleanText(s: string | undefined, max: number) {
  const t = (s || "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

/** A coordinate pair is only published when it is a real pin or geocoded venue, never a city-centre fallback. */
export function hasRealGeo(e: Pick<SeoEvent, "lat" | "lng" | "geoSource">) {
  return typeof e.lat === "number" && typeof e.lng === "number" && Number.isFinite(e.lat) && Number.isFinite(e.lng) && !!e.geoSource && e.geoSource !== "city";
}

/** schema.org Event, following Google's event structured data guide.
 * Returns null when there is no usable start date: Google requires startDate, and we never make one up. */
export function eventJsonLd(e: SeoEvent, origin = canonicalOrigin(), now = new Date()) {
  if (!e.startDateTime || Number.isNaN(new Date(e.startDateTime).getTime())) return null;
  const url = absUrl(`/events/${e.slug}`, origin);
  const currency = e.currency || "ZAR";
  const status = e.status || "published";
  const external = e.listingType === "external";
  const past = isPast(e, now);
  const dropIn = e.listingType === "drop_in";
  // Drop-in activities have no tickets or checkout, so they carry no offers.
  const types = external || dropIn ? [] : e.ticketTypes || [];
  // External listing: the only offer is the official seller's page, and Azantix is not named as organiser.
  const sellerUrl = external && e.externalTicketUrl?.startsWith("https://") ? e.externalTicketUrl : undefined;
  // A finished event has nothing left to buy, so it carries no offers rather than a stale "in stock".
  const offers: Record<string, unknown>[] = past
    ? []
    : sellerUrl
      ? [{ "@type": "Offer", url: sellerUrl }]
      : types.map((t) => ({
          "@type": "Offer",
          name: t.name,
          price: Number(t.price).toFixed(2),
          priceCurrency: currency,
          availability:
            status === "cancelled" || t.soldOut || e.soldOut ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
          url: `${url}#tickets`,
        }));
  const free = dropIn || (!external && types.length > 0 && types.every((t) => Number(t.price) === 0));
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Event",
    "@id": `${url}#event`,
    name: e.title,
    description: cleanText(e.description, 500) || undefined,
    startDate: sastIso(e.startDateTime),
    endDate: e.endDateTime ? sastIso(e.endDateTime) : undefined,
    eventStatus: status === "cancelled" ? "https://schema.org/EventCancelled" : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    inLanguage: "en-ZA",
    isAccessibleForFree: free ? true : undefined,
    location: {
      "@type": "Place",
      name: e.venueName || e.city || "South Africa",
      address: {
        "@type": "PostalAddress",
        streetAddress: e.venueAddress || undefined,
        addressLocality: e.city || undefined,
        addressCountry: (e.country || "ZA").toUpperCase(),
      },
      geo: hasRealGeo(e) ? { "@type": "GeoCoordinates", latitude: e.lat, longitude: e.lng } : undefined,
    },
    image: [e.bannerImageUrl && /^https?:\/\//i.test(e.bannerImageUrl) ? e.bannerImageUrl : `${url}/og`],
    url,
    offers: offers.length ? offers : undefined,
    organizer: e.organizer && !external
      ? {
          "@type": "Organization",
          name: e.organizer.businessName,
          url: e.organizer.slug ? absUrl(`/organiser/${e.organizer.slug}`, origin) : undefined,
        }
      : undefined,
  };
  return prune(data);
}

export type Crumb = { name: string; path: string };

/** schema.org BreadcrumbList. The last crumb is the page itself. */
export function breadcrumbJsonLd(crumbs: Crumb[], origin = canonicalOrigin()) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: absUrl(c.path, origin) })),
  };
}

/** schema.org ItemList of event pages for a landing page. Capped at 100: it names the page's contents, it is not a feed. */
export function itemListJsonLd(events: Pick<SeoEvent, "slug" | "title">[], origin = canonicalOrigin()) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: events.slice(0, 100).map((e, i) => ({ "@type": "ListItem", position: i + 1, url: absUrl(`/events/${e.slug}`, origin), name: e.title })),
  };
}

/** Home > City > Event for an event page. The city step only appears when a city landing page exists for it. */
export function eventCrumbs(e: SeoEvent): Crumb[] {
  const l = LANDINGS.find((x) => x.path.startsWith("/events/") && x.match(e));
  return [{ name: "Home", path: "/" }, ...(l ? [{ name: `Events in ${l.name}`, path: l.path }] : []), { name: e.title, path: `/events/${e.slug}` }];
}

/** Hreflang alternates. One language, one region: en-ZA is also the x-default. */
export function pageAlternates(path: string) {
  return { canonical: path, languages: { "en-ZA": path, "x-default": path } };
}

export function organizationJsonLd(origin = canonicalOrigin()) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": `${origin}/#organization`,
      name: "Azantix",
      url: origin,
      logo: absUrl("/brand/logo.png", origin),
      email: "support@azantix.co.za",
      areaServed: "ZA",
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${origin}/#website`,
      name: "Azantix",
      url: origin,
      inLanguage: "en-ZA",
      publisher: { "@id": `${origin}/#organization` },
      // The home page reads ?q= into its search box, so this link works.
      potentialAction: { "@type": "SearchAction", target: `${origin}/?q={search_term_string}`, "query-input": "required name=search_term_string" },
    },
  ];
}

export function faqJsonLd(faq: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}

/** Make JSON safe inside a <script> tag. */
export function jsonLdScript(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function prune<T>(v: T): T {
  if (Array.isArray(v)) return v.map(prune) as T;
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (val === undefined || val === null || val === "") continue;
      out[k] = prune(val);
    }
    return out as T;
  }
  return v;
}

// ---- Landing pages -------------------------------------------------------

export type Landing = {
  path: string;
  name: string;
  title: string;
  description: string;
  intro: string;
  match: (e: SeoEvent) => boolean;
  faq: { q: string; a: string }[];
};

const has = (e: SeoEvent, words: string[], fields: (keyof SeoEvent)[]) => {
  const hay = fields.map((f) => String(e[f] || "")).join(" ").toLowerCase();
  return words.some((w) => hay.includes(w));
};

const cityMatch = (words: string[]) => (e: SeoEvent) => has(e, words, ["city", "venueAddress"]);
const word = (w: string) => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z])`, "i");
const campusMatch = (words: string[]) => (e: SeoEvent) =>
  words.some((w) => word(w).test(e.campus || "")) ||
  words.filter((w) => w.length > 4).some((w) => word(w).test(`${e.venueName || ""} ${e.venueAddress || ""}`));

const payFaq = {
  q: "How do I pay for tickets on Azantix?",
  a: "Pay by card, EFT, Capitec Pay or SnapScan. Your ticket arrives in the app or on WhatsApp, and you can print it or get a door code by SMS if you have no smartphone.",
};
const noSignalFaq = {
  q: "Will my ticket scan if there's no signal at the venue?",
  a: "Yes. The Azantix Gate scanner checks tickets offline, so entry keeps moving when the network drops or during load-shedding.",
};

function cityLanding(slug: string, name: string, words: string[], intro: string): Landing {
  return {
    path: `/events/${slug}`,
    name,
    title: `Events in ${name} – tickets for gigs, church and campus nights | Azantix`,
    description: `Upcoming events in ${name}: amapiano, gospel, campus and community events. Buy tickets online and pay the South African way.`,
    intro,
    match: cityMatch(words),
    faq: [
      { q: `What's on in ${name} this weekend?`, a: `See the list on this page, or the weekend page for ${name}. It updates as organisers add events.` },
      payFaq,
      noSignalFaq,
    ],
  };
}

function campusLanding(slug: string, short: string, full: string, words: string[], intro: string): Landing {
  return {
    path: `/campus/${slug}`,
    name: `${short} campus events`,
    title: `${short} events – ${full} campus tickets | Azantix`,
    description: `Upcoming ${short} events: society nights, sport, drama and parties near ${full}. Student tickets on Azantix.`,
    intro,
    match: campusMatch(words),
    faq: [
      { q: `Are there student-only tickets for ${short} events?`, a: "Some organisers sell campus-only or student tickets. Verify your student email on Azantix to see them." },
      { q: `Can my ${short} society sell tickets on Azantix?`, a: "Yes. Apply as an organiser, create the event and share the link on your society's WhatsApp groups and socials." },
      payFaq,
    ],
  };
}

export const LANDINGS: Landing[] = [
  cityLanding("pretoria", "Pretoria", ["pretoria", "tshwane", "hatfield", "soshanguve", "centurion", "mamelodi"],
    "From Hatfield student nights to church services in Mamelodi and Soshanguve, these are the upcoming events in Pretoria and Tshwane."),
  cityLanding("johannesburg", "Johannesburg", ["johannesburg", "joburg", "jozi", "soweto", "sandton", "braamfontein", "midrand"],
    "Amapiano in Soweto, shows in Braamfontein and events across Sandton and Midrand: the upcoming events in Johannesburg."),
  cityLanding("cape-town", "Cape Town", ["cape town", "stellenbosch", "khayelitsha", "bellville"],
    "Upcoming events in Cape Town and the Winelands, from Khayelitsha to Stellenbosch."),
  cityLanding("durban", "Durban", ["durban", "ethekwini", "umhlanga", "umlazi", "pinetown"],
    "Upcoming events in Durban and eThekwini, from Umlazi to Umhlanga."),
  campusLanding("tut", "TUT", "Tshwane University of Technology", ["tut", "tshwane university", "soshanguve"],
    "Upcoming events for TUT students across the Pretoria, Soshanguve and Ga-Rankuwa campuses."),
  campusLanding("up", "UP", "University of Pretoria", ["up", "university of pretoria", "tuks", "hatfield"],
    "Upcoming events for Tuks students, in and around the Hatfield campus."),
  campusLanding("wits", "Wits", "University of the Witwatersrand", ["wits", "witwatersrand", "braamfontein"],
    "Upcoming events for Wits students in Braamfontein and around Johannesburg."),
  {
    path: "/amapiano",
    name: "Amapiano events",
    title: "Amapiano events & tickets in South Africa | Azantix",
    description: "Upcoming amapiano parties, gigs and festivals in Pretoria, Johannesburg, Durban and Cape Town. Buy tickets on Azantix.",
    intro: "Amapiano started in Gauteng's townships. These are the upcoming amapiano events across South Africa, from Pretoria to Durban.",
    match: (e) => has(e, ["amapiano", "piano", "yanos"], ["title", "description", "category"]),
    faq: [
      { q: "Where are the next amapiano events?", a: "This page lists every upcoming amapiano event on Azantix, soonest first." },
      payFaq,
      noSignalFaq,
    ],
  },
  {
    path: "/gospel",
    name: "Church & gospel events",
    title: "Gospel concerts & church events in South Africa | Azantix",
    description: "Upcoming gospel concerts, church conferences, revivals and choir events in South Africa. Tickets and free registration on Azantix.",
    intro: "Gospel concerts, choir competitions, conferences and church services across South Africa.",
    match: (e) => e.category === "religious" || has(e, ["gospel", "church", "choir", "worship", "revival"], ["title", "description", "category"]),
    faq: [
      { q: "Can our church use Azantix for free events?", a: "Yes. Free events work the same way: people register, get a ticket and are scanned in at the door." },
      payFaq,
      { q: "Can older members without smartphones attend?", a: "Yes. Tickets can be printed, sent as an SMS door code, or bought by a family member in the guest's name." },
    ],
  },
];

export function landingFor(path: string) {
  return LANDINGS.find((l) => l.path === path);
}

export function landingEvents<T extends SeoEvent>(l: Landing, events: T[], now = new Date()): T[] {
  return events.filter((e) => isListable(e, now) && l.match(e)).sort((a, b) => a.startDateTime.localeCompare(b.startDateTime));
}

// ---- Weekly pages --------------------------------------------------------

export type Weekly = { path: string; city: string; landing: string };
export const WEEKLIES: Weekly[] = [
  { path: "/whats-on/pretoria-this-weekend", city: "Pretoria", landing: "/events/pretoria" },
  { path: "/whats-on/johannesburg-this-weekend", city: "Johannesburg", landing: "/events/johannesburg" },
];

/** Friday 00:00 to Monday 00:00, South African time. From Friday to Sunday it is the current weekend. */
export function weekendWindow(now = new Date()) {
  const local = new Date(now.getTime() + SAST_MS);
  const dow = local.getUTCDay(); // 0 Sun … 6 Sat
  const back = dow === 0 ? 2 : dow === 6 ? 1 : dow === 5 ? 0 : -(5 - dow);
  const fri = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - back) - SAST_MS;
  return { start: new Date(fri), end: new Date(fri + 3 * 24 * 60 * 60 * 1000) };
}

export function weekendEvents<T extends SeoEvent>(w: Weekly, events: T[], now = new Date()): T[] {
  const l = landingFor(w.landing);
  const { start, end } = weekendWindow(now);
  return events
    .filter((e) => isListable(e, now) && (!l || l.match(e)))
    .filter((e) => {
      const s = new Date(e.startDateTime).getTime();
      const f = new Date(e.endDateTime || e.startDateTime).getTime();
      return s < end.getTime() && f >= start.getTime();
    })
    .sort((a, b) => a.startDateTime.localeCompare(b.startDateTime));
}

// ---- Sitemap -------------------------------------------------------------

export const STATIC_PATHS = ["/", "/explore", "/market", "/campus", "/campus/societies", "/campus/nearby", "/resale", "/help", "/privacy", "/terms"];

export function sitemapEntries(events: SeoEvent[], now = new Date(), origin = canonicalOrigin()) {
  const live = events.filter((e) => isListable(e, now));
  const out: { url: string; changeFrequency: "daily" | "weekly" | "monthly"; priority: number }[] = [];
  for (const p of STATIC_PATHS) out.push({ url: absUrl(p, origin), changeFrequency: p === "/" ? "daily" : "monthly", priority: p === "/" ? 1 : 0.3 });
  for (const l of LANDINGS) out.push({ url: absUrl(l.path, origin), changeFrequency: "daily", priority: 0.8 });
  for (const w of WEEKLIES) out.push({ url: absUrl(w.path, origin), changeFrequency: "daily", priority: 0.7 });
  for (const e of live) out.push({ url: absUrl(`/events/${e.slug}`, origin), changeFrequency: "daily", priority: 0.9 });
  return out;
}

/** robots.txt Disallow list. The menu-linked private pages are noindex-only instead (see private-paths.ts). */
export const ROBOTS_DISALLOW = BLOCKED_PATHS;

// ---- Organiser button ----------------------------------------------------

export function ticketButtonSnippet(slug: string, title: string, origin = canonicalOrigin()) {
  const url = `${absUrl(`/events/${slug}`, origin)}?src=button`;
  const safe = title.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c] as string);
  return `<a href="${url}" target="_blank" rel="noopener" title="${safe} tickets on Azantix" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#059669;color:#121212;font:600 16px/1 system-ui,sans-serif;text-decoration:none">Get tickets on Azantix</a>`;
}


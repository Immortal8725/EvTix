// Search helpers: canonical origin, Event structured data, landing pages, weekly pages and the sitemap list.
// Pure functions only (no "@/" imports) so node:test can load this file directly.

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

export function eventTitle(e: Pick<SeoEvent, "title" | "venueName" | "city">) {
  const where = [e.venueName, e.city].filter((s) => s && s.trim()).join(", ");
  return where ? `${e.title} tickets – ${where} | Azantix` : `${e.title} tickets | Azantix`;
}

function cleanText(s: string | undefined, max: number) {
  const t = (s || "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

/** schema.org Event, following Google's event structured data guide. */
export function eventJsonLd(e: SeoEvent, origin = canonicalOrigin()) {
  const url = absUrl(`/events/${e.slug}`, origin);
  const currency = e.currency || "ZAR";
  const status = e.status || "published";
  const external = e.listingType === "external";
  const types = external ? [] : e.ticketTypes || [];
  // External listing: the only offer is the official seller's page, and Azantix is not named as organiser.
  const sellerUrl = external && e.externalTicketUrl?.startsWith("https://") ? e.externalTicketUrl : undefined;
  const offers: Record<string, unknown>[] = sellerUrl ? [{ "@type": "Offer", url: sellerUrl }] : types.map((t) => ({
    "@type": "Offer",
    name: t.name,
    price: Number(t.price).toFixed(2),
    priceCurrency: currency,
    availability:
      status === "cancelled" || t.soldOut || e.soldOut ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
    url: `${url}#tickets`,
  }));
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: e.title,
    description: cleanText(e.description, 500) || undefined,
    startDate: sastIso(e.startDateTime),
    endDate: e.endDateTime ? sastIso(e.endDateTime) : undefined,
    eventStatus: status === "cancelled" ? "https://schema.org/EventCancelled" : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: e.venueName || e.city || "South Africa",
      address: {
        "@type": "PostalAddress",
        streetAddress: e.venueAddress || undefined,
        addressLocality: e.city || undefined,
        addressCountry: (e.country || "ZA").toUpperCase(),
      },
    },
    image: [e.bannerImageUrl ? absUrl(e.bannerImageUrl, origin) : `${url}/og`],
    url,
    offers: offers.length ? offers : undefined,
    organizer: e.organizer && !external
      ? {
          "@type": "Organization",
          name: e.organizer.businessName,
          url: e.organizer.slug ? absUrl(`/o/${e.organizer.slug}`, origin) : undefined,
        }
      : undefined,
  };
  return prune(data);
}

export function organizationJsonLd(origin = canonicalOrigin()) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Azantix",
      url: origin,
      logo: absUrl("/favicon.ico", origin),
      email: "support@azantix.co.za",
      areaServed: "ZA",
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Azantix",
      url: origin,
      inLanguage: "en-ZA",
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

// /campus/societies needs a confirmed student email, so it is noindex and not in the sitemap.
export const STATIC_PATHS = ["/", "/campus", "/resale", "/privacy", "/terms"];

export function sitemapEntries(events: SeoEvent[], now = new Date(), origin = canonicalOrigin()) {
  const live = events.filter((e) => isListable(e, now));
  const out: { url: string; changeFrequency: "daily" | "weekly" | "monthly"; priority: number }[] = [];
  for (const p of STATIC_PATHS) out.push({ url: absUrl(p, origin), changeFrequency: p === "/" ? "daily" : "monthly", priority: p === "/" ? 1 : 0.3 });
  // A landing or weekly page with no events is served noindex (thin content), so leave it out of the
  // sitemap too: listing a noindex URL in a sitemap is a mixed signal Search Console flags. If the event
  // feed is empty (API asleep or down) keep them all, so a cold start never empties the sitemap.
  const feedUp = live.length > 0;
  for (const l of LANDINGS) {
    if (feedUp && landingEvents(l, live, now).length === 0) continue;
    out.push({ url: absUrl(l.path, origin), changeFrequency: "daily", priority: 0.8 });
  }
  for (const w of WEEKLIES) {
    if (feedUp && weekendEvents(w, live, now).length === 0) continue;
    out.push({ url: absUrl(w.path, origin), changeFrequency: "daily", priority: 0.7 });
  }
  for (const e of live) out.push({ url: absUrl(`/events/${e.slug}`, origin), changeFrequency: "daily", priority: 0.9 });
  return out;
}

export const ROBOTS_DISALLOW = ["/tickets", "/organizer", "/scanner", "/door", "/login", "/admin", "/api", "/checkout", "/orders", "/account", "/pay", "/split", "/claim", "/embed"];

// ---- Organiser button ----------------------------------------------------

export function ticketButtonSnippet(slug: string, title: string, origin = canonicalOrigin()) {
  const url = `${absUrl(`/events/${slug}`, origin)}?src=button`;
  const safe = title.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c] as string);
  return `<a href="${url}" target="_blank" rel="noopener" title="${safe} tickets on Azantix" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#e4b93b;color:#0c0906;font:600 16px/1 system-ui,sans-serif;text-decoration:none">Get tickets on Azantix</a>`;
}


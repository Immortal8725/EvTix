/* eslint-disable @typescript-eslint/no-explicit-any -- JSON-LD is untyped JSON; the test inspects its shape. */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CANONICAL_ORIGIN,
  LANDINGS,
  ROBOTS_DISALLOW,
  WEEKLIES,
  breadcrumbJsonLd,
  canonicalOrigin,
  eventCrumbs,
  eventDescription,
  eventJsonLd,
  eventTitle,
  hasRealGeo,
  itemListJsonLd,
  pageAlternates,
  sastDate,
  sastDateTime,
  isListable,
  jsonLdScript,
  landingEvents,
  landingFor,
  organizationJsonLd,
  sastIso,
  shouldNoindex,
  sitemapEntries,
  ticketButtonSnippet,
  weekendEvents,
  weekendWindow,
  type SeoEvent,
} from "../src/lib/seo";
import { isPrivatePath, privateHeaderSources } from "../src/lib/private-paths";

const NOW = new Date("2026-10-22T19:00:00Z"); // Thursday 21:00 SAST

const ev = (over: Partial<SeoEvent> = {}): SeoEvent => ({
  slug: "gospel-night-1a2b",
  title: "Gospel Night",
  description: "An evening of praise.\n\nBring a friend.",
  category: "religious",
  startDateTime: "2026-10-24T16:00:00Z",
  endDateTime: "2026-10-24T20:00:00Z",
  venueName: "Church on the Curve",
  venueAddress: "12 Church St, Hatfield",
  city: "Pretoria",
  country: "ZA",
  currency: "ZAR",
  status: "published",
  ticketTypes: [
    { name: "General", price: 100 },
    { name: "VIP", price: "250.5", soldOut: true },
  ],
  organizer: { businessName: "Grace House", slug: "grace-house" },
  ...over,
});

test("canonical origin is always www", () => {
  assert.equal(canonicalOrigin(undefined), CANONICAL_ORIGIN);
  assert.equal(canonicalOrigin("https://azantix.co.za/"), "https://www.azantix.co.za");
  assert.equal(canonicalOrigin("http://localhost:43123"), "http://localhost:43123");
});

test("SAST timestamps carry +02:00", () => {
  assert.equal(sastIso("2026-10-24T16:00:00Z"), "2026-10-24T18:00:00+02:00");
  assert.equal(sastIso("2026-10-24T23:30:00Z"), "2026-10-25T01:30:00+02:00");
});

test("event JSON-LD matches Google's required and recommended Event fields", () => {
  const d = eventJsonLd(ev(), CANONICAL_ORIGIN, NOW) as Record<string, any>;
  assert.equal(d["@context"], "https://schema.org");
  assert.equal(d["@type"], "Event");
  assert.equal(d.name, "Gospel Night");
  assert.equal(d.startDate, "2026-10-24T18:00:00+02:00");
  assert.equal(d.endDate, "2026-10-24T22:00:00+02:00");
  assert.equal(d.eventStatus, "https://schema.org/EventScheduled");
  assert.equal(d.eventAttendanceMode, "https://schema.org/OfflineEventAttendanceMode");
  assert.equal(d.location["@type"], "Place");
  assert.equal(d.location.name, "Church on the Curve");
  assert.deepEqual(d.location.address, {
    "@type": "PostalAddress",
    streetAddress: "12 Church St, Hatfield",
    addressLocality: "Pretoria",
    addressCountry: "ZA",
  });
  assert.equal(d.url, "https://www.azantix.co.za/events/gospel-night-1a2b");
  assert.ok(Array.isArray(d.image) && d.image[0].startsWith("https://www.azantix.co.za/"));
  assert.equal(d.offers.length, 2);
  assert.deepEqual(d.offers[0], {
    "@type": "Offer",
    name: "General",
    price: "100.00",
    priceCurrency: "ZAR",
    availability: "https://schema.org/InStock",
    url: "https://www.azantix.co.za/events/gospel-night-1a2b#tickets",
  });
  assert.equal(d.offers[1].availability, "https://schema.org/SoldOut");
  assert.equal(d.organizer["@type"], "Organization");
  assert.equal(d.organizer.url, "https://www.azantix.co.za/organiser/grace-house");
  assert.equal(d.description, "An evening of praise. Bring a friend.");
  // No empty or undefined values sneak into the output.
  assert.ok(!JSON.stringify(d).includes("null") && !/"":/.test(JSON.stringify(d)));
});

test("cancelled events are marked cancelled and sold out", () => {
  const d = eventJsonLd(ev({ status: "cancelled" }), CANONICAL_ORIGIN, NOW) as Record<string, any>;
  assert.equal(d.eventStatus, "https://schema.org/EventCancelled");
  assert.ok(d.offers.every((o: any) => o.availability === "https://schema.org/SoldOut"));
});

test("JSON-LD is safe inside a script tag", () => {
  const s = jsonLdScript(eventJsonLd(ev({ title: "</script><b>x" }), CANONICAL_ORIGIN));
  assert.ok(!s.includes("</script>"));
  assert.equal(JSON.parse(s).name, "</script><b>x");
});

test("organisation and website JSON-LD", () => {
  const [org, site] = organizationJsonLd(CANONICAL_ORIGIN) as Record<string, any>[];
  assert.equal(org["@type"], "Organization");
  assert.equal(site["@type"], "WebSite");
  assert.equal(site.url, CANONICAL_ORIGIN);
});

test("titles follow '{Event} tickets – {date}, {City} | Azantix' and drop the brand when long", () => {
  assert.equal(eventTitle(ev()), "Gospel Night tickets – 24 Oct 2026, Pretoria | Azantix");
  assert.equal(eventTitle({ title: "X", venueName: "", city: "" }), "X tickets | Azantix");
  assert.equal(eventTitle({ title: "X", venueName: "Hall", city: "" }), "X tickets – Hall | Azantix");
  const long = eventTitle(ev({ title: "A very long event title that keeps going and going" }));
  assert.ok(!long.endsWith("| Azantix") && long.length > 65);
});

test("dates are always South African time, whatever zone the server runs in", () => {
  assert.equal(sastDate("2026-11-29T23:30:00Z"), "30 Nov 2026"); // 01:30 SAST next day
  assert.match(sastDateTime("2026-11-29T02:00:00Z"), /^Sun, 29 Nov 2026, 04:00$/);
});

test("meta description: when, where, price, then the organiser's words, within 160 characters", () => {
  const d = eventDescription(ev(), NOW);
  assert.ok(d.startsWith("Sat, 24 Oct 2026, 18:00 at Church on the Curve, Pretoria. Tickets from R100."), d);
  assert.ok(d.includes("An evening of praise."));
  assert.ok(d.length <= 160, String(d.length));
  const long = eventDescription(ev({ description: "word ".repeat(200) }), NOW);
  assert.ok(long.length <= 160 && long.endsWith("…"));
  assert.ok(eventDescription(ev({ listingType: "external", ticketTypes: [] }), NOW).includes("Tickets are sold by the organiser."));
  assert.ok(eventDescription(ev({ soldOut: true }), NOW).includes("Sold out."));
  assert.ok(eventDescription(ev({ ticketTypes: [{ name: "Free", price: 0 }] }), NOW).includes("Free entry."));
  assert.ok(eventDescription(ev({ startDateTime: "2026-10-01T10:00:00Z", endDateTime: "2026-10-01T12:00:00Z" }), NOW).includes("already taken place"));
  assert.ok(eventDescription(ev({ status: "cancelled" }), NOW).includes("cancelled"));
});

test("external listing: the offer is the real seller, no Azantix price, no organiser", () => {
  const d = eventJsonLd(ev({ listingType: "external", externalTicketUrl: "https://www.quicket.co.za/events/1-x/", ticketTypes: [], organizer: { businessName: "Poster" } }), CANONICAL_ORIGIN, NOW) as Record<string, any>;
  assert.deepEqual(d.offers, [{ "@type": "Offer", url: "https://www.quicket.co.za/events/1-x/" }]);
  assert.equal(d.organizer, undefined);
  const http = eventJsonLd(ev({ listingType: "external", externalTicketUrl: "http://insecure.example/x", ticketTypes: [] }), CANONICAL_ORIGIN, NOW) as Record<string, any>;
  assert.equal(http.offers, undefined);
});

test("no usable start date means no Event data, never an invented one", () => {
  assert.equal(eventJsonLd(ev({ startDateTime: "" }), CANONICAL_ORIGIN, NOW), null);
  assert.equal(eventJsonLd(ev({ startDateTime: "not a date" }), CANONICAL_ORIGIN, NOW), null);
});

test("finished events carry no offers; free events say so; ids and language are set", () => {
  const past = eventJsonLd(ev({ startDateTime: "2026-10-01T10:00:00Z", endDateTime: "2026-10-01T12:00:00Z" }), CANONICAL_ORIGIN, NOW) as Record<string, any>;
  assert.equal(past.offers, undefined);
  const free = eventJsonLd(ev({ ticketTypes: [{ name: "RSVP", price: 0 }] }), CANONICAL_ORIGIN, NOW) as Record<string, any>;
  assert.equal(free.isAccessibleForFree, true);
  assert.equal(free["@id"], "https://www.azantix.co.za/events/gospel-night-1a2b#event");
  assert.equal(free.inLanguage, "en-ZA");
  const paid = eventJsonLd(ev(), CANONICAL_ORIGIN, NOW) as Record<string, any>;
  assert.equal(paid.isAccessibleForFree, undefined);
});

test("geo is published only for a real pin, never a city-centre guess or a missing value", () => {
  assert.ok(hasRealGeo({ lat: -25.5, lng: 28.1, geoSource: "pin" }));
  assert.ok(!hasRealGeo({ lat: -25.5, lng: 28.1, geoSource: "city" }));
  assert.ok(!hasRealGeo({ lat: -25.5, lng: 28.1, geoSource: null }));
  assert.ok(!hasRealGeo({ lat: null, lng: null, geoSource: "pin" }));
  const d = eventJsonLd(ev({ lat: -25.5, lng: 28.1, geoSource: "pin" }), CANONICAL_ORIGIN, NOW) as Record<string, any>;
  assert.deepEqual(d.location.geo, { "@type": "GeoCoordinates", latitude: -25.5, longitude: 28.1 });
  assert.equal((eventJsonLd(ev({ lat: -25.5, lng: 28.1, geoSource: "city" }), CANONICAL_ORIGIN, NOW) as Record<string, any>).location.geo, undefined);
});

test("a banner that is not an http(s) URL falls back to the generated share card", () => {
  const d = eventJsonLd(ev({ bannerImageUrl: "javascript:alert(1)" }), CANONICAL_ORIGIN, NOW) as Record<string, any>;
  assert.deepEqual(d.image, ["https://www.azantix.co.za/events/gospel-night-1a2b/og"]);
  const ok = eventJsonLd(ev({ bannerImageUrl: "https://cdn.example/p.jpg" }), CANONICAL_ORIGIN, NOW) as Record<string, any>;
  assert.deepEqual(ok.image, ["https://cdn.example/p.jpg"]);
});

test("breadcrumbs: Home > city landing > event, positions in order, absolute URLs", () => {
  const crumbs = eventCrumbs(ev());
  assert.deepEqual(crumbs.map((c) => c.path), ["/", "/events/pretoria", "/events/gospel-night-1a2b"]);
  const ld = breadcrumbJsonLd(crumbs, CANONICAL_ORIGIN) as Record<string, any>;
  assert.equal(ld["@type"], "BreadcrumbList");
  assert.deepEqual(ld.itemListElement.map((i: any) => i.position), [1, 2, 3]);
  assert.ok(ld.itemListElement.every((i: any) => i.item.startsWith("https://www.azantix.co.za/")));
  const nowhere = eventCrumbs(ev({ city: "Nairobi", country: "KE", venueAddress: "", campus: "", category: "music", title: "Gig", venueName: "Hall" }));
  assert.equal(nowhere.length, 2);
});

test("item list names event pages, capped at 100", () => {
  const many = Array.from({ length: 150 }, (_, i) => ({ slug: `e${i}`, title: `E${i}` }));
  const ld = itemListJsonLd(many, CANONICAL_ORIGIN) as Record<string, any>;
  assert.equal(ld.itemListElement.length, 100);
  assert.equal(ld.itemListElement[0].url, "https://www.azantix.co.za/events/e0");
});

test("hreflang: en-ZA and x-default point at the canonical path", () => {
  assert.deepEqual(pageAlternates("/campus"), { canonical: "/campus", languages: { "en-ZA": "/campus", "x-default": "/campus" } });
});

test("website JSON-LD has a working search action and links to the organisation", () => {
  const [org, site] = organizationJsonLd(CANONICAL_ORIGIN) as Record<string, any>[];
  assert.equal(org.logo, "https://www.azantix.co.za/brand/logo.png");
  assert.equal(site.potentialAction["@type"], "SearchAction");
  assert.equal(site.potentialAction.target, "https://www.azantix.co.za/?q={search_term_string}");
  assert.deepEqual(site.publisher, { "@id": org["@id"] });
});

test("only upcoming, published, South African events are listable", () => {
  assert.ok(isListable(ev(), NOW));
  assert.ok(!isListable(ev({ startDateTime: "2026-10-18T09:00:00Z", endDateTime: "2026-10-18T12:00:00Z" }), NOW));
  assert.ok(!isListable(ev({ status: "cancelled" }), NOW));
  assert.ok(!isListable(ev({ status: "taken_down" }), NOW));
  assert.ok(!isListable(ev({ country: "NG" }), NOW));
  assert.ok(shouldNoindex(ev({ status: "draft" })));
  assert.ok(!shouldNoindex(ev({ status: "cancelled" })));
});

test("sitemap has landings, weeklies and only live events", () => {
  const list = sitemapEntries(
    [ev(), ev({ slug: "old", startDateTime: "2026-10-01T10:00:00Z", endDateTime: "2026-10-01T12:00:00Z" }), ev({ slug: "lagos", country: "NG" }), ev({ slug: "gone", status: "taken_down" })],
    NOW,
    CANONICAL_ORIGIN,
  ).map((e) => e.url);
  assert.ok(list.includes("https://www.azantix.co.za/events/gospel-night-1a2b"));
  for (const bad of ["old", "lagos", "gone"]) assert.ok(!list.includes(`https://www.azantix.co.za/events/${bad}`));
  for (const l of LANDINGS) assert.ok(list.includes(`https://www.azantix.co.za${l.path}`));
  for (const w of WEEKLIES) assert.ok(list.includes(`https://www.azantix.co.za${w.path}`));
  assert.ok(list.every((u) => u.startsWith("https://www.azantix.co.za")));
});

test("robots.txt blocks the never-public areas; menu-linked private pages are noindex instead", () => {
  for (const p of ["/admin", "/api", "/checkout", "/account", "/orders", "/pay"]) assert.ok(ROBOTS_DISALLOW.includes(p));
  for (const p of ["/tickets", "/organizer", "/scanner", "/door", "/login"]) {
    assert.ok(!ROBOTS_DISALLOW.includes(p), `${p} must stay crawlable so its noindex is seen`);
    assert.ok(isPrivatePath(p));
  }
});

test("private paths cover sub-pages and the societies admin pages, and leave public pages alone", () => {
  for (const p of ["/organizer/events/abc/edit", "/tickets/123", "/account/delete", "/admin/ops", "/campus/societies/5/insights", "/campus/societies/5", "/refunds"]) assert.ok(isPrivatePath(p), p);
  for (const p of ["/", "/events/gospel-night-1a2b", "/blog", "/blog/some-post", "/campus", "/campus/societies", "/campus/nearby", "/events/pretoria", "/organiser/grace-house", "/venue/the-orbit", "/resale", "/help"]) assert.ok(!isPrivatePath(p), p);
  const sources = privateHeaderSources();
  assert.ok(sources.includes("/organizer/:path*") && sources.includes("/campus/societies/:id"));
  assert.ok(!sources.includes("/campus/societies"));
});

test("sitemap lists public pages only and gives no made-up lastmod", () => {
  const list = sitemapEntries([ev()], NOW, CANONICAL_ORIGIN);
  const urls = list.map((e) => e.url);
  for (const p of ["/explore", "/help", "/privacy", "/terms", "/campus/nearby"]) assert.ok(urls.includes(`https://www.azantix.co.za${p}`), p);
  for (const p of ["/refunds", "/tickets", "/login", "/organizer"]) assert.ok(!urls.includes(`https://www.azantix.co.za${p}`), p);
  assert.ok(list.every((e) => !("lastModified" in e)));
  assert.equal(new Set(urls).size, urls.length);
});

test("landing pages match the right events", () => {
  const pta = landingFor("/events/pretoria")!;
  const jhb = landingFor("/events/johannesburg")!;
  const up = landingFor("/campus/up")!;
  const tut = landingFor("/campus/tut")!;
  const gospel = landingFor("/gospel")!;
  const piano = landingFor("/amapiano")!;
  const events = [ev(), ev({ slug: "soweto", title: "Amapiano Sundays", category: "nightlife", city: "Soweto, Johannesburg", venueAddress: "Vilakazi St", venueName: "Kwa Lounge" })];
  assert.deepEqual(landingEvents(pta, events, NOW).map((e) => e.slug), ["gospel-night-1a2b"]);
  assert.deepEqual(landingEvents(jhb, events, NOW).map((e) => e.slug), ["soweto"]);
  assert.deepEqual(landingEvents(gospel, events, NOW).map((e) => e.slug), ["gospel-night-1a2b"]);
  assert.deepEqual(landingEvents(piano, events, NOW).map((e) => e.slug), ["soweto"]);
  assert.ok(up.match(ev({ campus: "UP" })));
  assert.ok(!up.match(ev({ campus: "TUT", venueAddress: "", venueName: "Group Hall" })));
  assert.ok(tut.match(ev({ campus: "TUT" })));
  const titles = new Set(LANDINGS.map((l) => l.title));
  assert.equal(titles.size, LANDINGS.length);
  assert.ok(LANDINGS.every((l) => l.faq.length >= 2 && l.intro.length > 20));
});

test("weekend window runs Friday to Monday in SA time", () => {
  const { start, end } = weekendWindow(NOW);
  assert.equal(start.toISOString(), "2026-10-22T22:00:00.000Z"); // Fri 23 Oct 00:00 SAST
  assert.equal(end.toISOString(), "2026-10-25T22:00:00.000Z");
  const sun = weekendWindow(new Date("2026-10-25T10:00:00Z"));
  assert.equal(sun.start.toISOString(), "2026-10-22T22:00:00.000Z");
  const w = WEEKLIES[0];
  const list = weekendEvents(w, [ev(), ev({ slug: "next", startDateTime: "2026-10-31T16:00:00Z", endDateTime: "2026-10-31T18:00:00Z" })], NOW);
  assert.deepEqual(list.map((e) => e.slug), ["gospel-night-1a2b"]);
});

test("organiser button links back with a source tag and escapes the title", () => {
  const s = ticketButtonSnippet("gospel-night-1a2b", 'Praise "Live" <2026>', CANONICAL_ORIGIN);
  assert.ok(s.includes('href="https://www.azantix.co.za/events/gospel-night-1a2b?src=button"'));
  assert.ok(s.includes("Get tickets on Azantix"));
  assert.ok(!s.includes("<2026>") && s.includes("&quot;Live&quot;"));
});

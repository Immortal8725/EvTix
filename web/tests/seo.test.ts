/* eslint-disable @typescript-eslint/no-explicit-any -- JSON-LD is untyped JSON; the test inspects its shape. */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CANONICAL_ORIGIN,
  LANDINGS,
  ROBOTS_DISALLOW,
  WEEKLIES,
  canonicalOrigin,
  eventJsonLd,
  eventTitle,
  isListable,
  landingEvents,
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
  const d = eventJsonLd(ev(), CANONICAL_ORIGIN) as Record<string, any>;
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
  assert.equal(d.organizer.url, "https://www.azantix.co.za/o/grace-house");
  assert.equal(d.description, "An evening of praise. Bring a friend.");
  // No empty or undefined values sneak into the output.
  assert.ok(!JSON.stringify(d).includes("null") && !/"":/.test(JSON.stringify(d)));
});

test("cancelled events are marked cancelled and sold out", () => {
  const d = eventJsonLd(ev({ status: "cancelled" }), CANONICAL_ORIGIN) as Record<string, any>;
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

test("titles follow '{Event} tickets – {Venue}, {City} | Azantix'", () => {
  assert.equal(eventTitle(ev()), "Gospel Night tickets – Church on the Curve, Pretoria | Azantix");
  assert.equal(eventTitle({ title: "X", venueName: "", city: "" }), "X tickets | Azantix");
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
  assert.ok(list.every((u) => u.startsWith("https://www.azantix.co.za")));
});

test("sitemap leaves out empty (noindex) landings, but keeps them all when the feed is empty", () => {
  const live = [ev()];
  const list = sitemapEntries(live, NOW, CANONICAL_ORIGIN).map((e) => e.url);
  for (const l of LANDINGS) {
    const has = landingEvents(l, live, NOW).length > 0;
    assert.equal(list.includes(`https://www.azantix.co.za${l.path}`), has, l.path);
  }
  const cold = sitemapEntries([], NOW, CANONICAL_ORIGIN).map((e) => e.url);
  for (const l of LANDINGS) assert.ok(cold.includes(`https://www.azantix.co.za${l.path}`));
  for (const w of WEEKLIES) assert.ok(cold.includes(`https://www.azantix.co.za${w.path}`));
});

test("robots blocks private areas", () => {
  for (const p of ["/tickets", "/organizer", "/scanner", "/door", "/login", "/admin", "/api"]) assert.ok(ROBOTS_DISALLOW.includes(p));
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

import { test } from "node:test";
import assert from "node:assert/strict";
import { cardPriceText, externalLabel, isExternal, publicEvents, safeTicketUrl, ticketBar } from "../src/lib/listing";
import { externalProblems } from "../src/lib/create-steps";
import { eventJsonLd } from "../src/lib/seo";

const now = new Date("2026-11-29T10:00:00Z");
const ext = {
  slug: "bulls-v-stormers",
  title: "Bulls v Stormers",
  venueName: "Loftus Versfeld",
  city: "Pretoria",
  country: "ZA",
  status: "published",
  startDateTime: "2026-12-20T15:00:00Z",
  endDateTime: "2026-12-20T17:00:00Z",
  listingType: "external",
  externalTicketUrl: "https://www.ticketpro.co.za/",
  externalTicketLabel: "Tickets on Ticketpro",
  ticketTypes: [],
  organizer: { businessName: "Azantix" },
};

test("external listings link out to the seller instead of Azantix checkout", () => {
  const bar = ticketBar(ext as never, null, now);
  assert.equal(bar.cta, "Tickets on Ticketpro");
  assert.equal(bar.href, "https://www.ticketpro.co.za/");
  assert.equal(bar.external, true);
  assert.equal(bar.label, "Sold by the organiser");
  // Even if a stray soldOut flag comes through, never offer the Azantix waiting list.
  assert.notEqual(ticketBar({ ...ext, soldOut: true } as never, null, now).cta, "Join waiting list");
  assert.equal(ticketBar({ ...ext, externalTicketUrl: "javascript:alert(1)" } as never, null, now).disabled, true);
  assert.equal(ticketBar({ ...ext, status: "cancelled" } as never, null, now).disabled, true);
});

test("only https seller links are used", () => {
  assert.equal(safeTicketUrl("https://www.quicket.co.za/events/1"), "https://www.quicket.co.za/events/1");
  for (const bad of ["javascript:alert(1)", "http://quicket.co.za", "data:text/html,x", "https://localhost/", "https://a:b@quicket.co.za/", "", null]) {
    assert.equal(safeTicketUrl(bad as string | null), null, String(bad));
  }
});

test("cards never show an Azantix price for external listings", () => {
  const fmt = (n: number) => `R${n}`;
  assert.equal(cardPriceText(ext, null, fmt), "Tickets sold elsewhere");
  assert.equal(cardPriceText({ listingType: "azantix" }, 150, fmt), "From R150");
  assert.equal(cardPriceText({}, null, fmt), "Waitlist");
  assert.equal(externalLabel({ listingType: "external" }), "Tickets on the official site");
  assert.equal(isExternal({ listingType: "azantix" }), false);
});

test("published external listings still appear in public lists", () => {
  assert.equal(publicEvents([ext] as never[], now).length, 1);
  assert.equal(publicEvents([{ ...ext, title: "Test listing" }] as never[], now).length, 0);
});

test("structured data points offers at the seller and doesn't name Azantix as organiser", () => {
  const ld = eventJsonLd(ext as never, "https://www.azantix.co.za", now) as Record<string, unknown>;
  const offers = ld.offers as { url: string }[];
  assert.equal(offers.length, 1);
  assert.equal(offers[0].url, "https://www.ticketpro.co.za/");
  assert.equal(ld.organizer, undefined);
});

test("create form checks the seller link", () => {
  assert.deepEqual(externalProblems("https://www.ticketpro.co.za/x", "Tickets on Ticketpro"), []);
  assert.equal(externalProblems("http://x.co.za", "")[0], "Add the official ticket link. It must start with https://");
  assert.equal(externalProblems("https://x.co.za", "x".repeat(81))[0], "Keep the button label under 80 characters");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { feedOrder, feedTicketAction, storyEvents, type FeedEvent } from "../src/lib/home-feed";

const fmt = (n: number) => `R${n}`;
const base: FeedEvent = {
  id: "1",
  slug: "real-event",
  title: "Real event",
  startDateTime: "2027-01-02T18:00:00Z",
  venueName: "A venue",
  city: "Pretoria",
};

// Test fixtures only; no real events are named here.
test("external listings in the feed link to the official seller, never Azantix checkout", () => {
  const a = feedTicketAction(
    { ...base, listingType: "external", externalTicketUrl: "https://seller.example/tickets", externalTicketLabel: "Tickets on Seller" },
    fmt,
  );
  assert.equal(a.external, true);
  assert.equal(a.href, "https://seller.example/tickets");
  assert.match(a.label, /^Tickets on Seller/);
  assert.equal(a.note, "Tickets sold elsewhere");
});

test("external listing with a missing or unsafe seller link falls back to the event page", () => {
  for (const url of [null, "javascript:alert(1)", "http://insecure.example/x"]) {
    const a = feedTicketAction({ ...base, listingType: "external", externalTicketUrl: url }, fmt);
    assert.equal(a.external, false);
    assert.equal(a.href, "/events/real-event");
    assert.equal(a.note, "Tickets sold elsewhere");
  }
});

test("Azantix events in the feed go to the event ticket section", () => {
  const a = feedTicketAction({ ...base, listingType: "azantix", ticketTypes: [{ price: 150 }, { price: 90 }] }, fmt);
  assert.equal(a.href, "/events/real-event#tickets");
  assert.equal(a.label, "Get tickets");
  assert.equal(a.note, "From R90");
  const sold = feedTicketAction({ ...base, soldOut: true, ticketTypes: [{ price: 90 }] }, fmt);
  assert.equal(sold.label, "Join waiting list");
});

test("stories only use events with a real poster, soonest first", () => {
  // Dates are relative to now so the test does not go stale as the calendar moves on.
    const day = 24 * 60 * 60 * 1000;
    const at = (days: number) => new Date(Date.now() + days * day).toISOString();
    const list = [
    { id: "b", bannerImageUrl: "https://img.example/b.jpg", startDateTime: at(31) },
    { id: "none", startDateTime: at(1) },
    { id: "a", bannerImageUrl: "https://img.example/a.jpg", startDateTime: at(4) },
  ];
  assert.deepEqual(storyEvents(list).map((e) => e.id), ["a", "b"]);
  assert.deepEqual(feedOrder(list).map((e) => e.id), ["none", "a", "b"]);
});

test("events that already started follow events that have not started, even when a long end date keeps them listed", () => {
  const now = new Date("2026-12-23T21:00:00Z");
  const list = [
    { id: "flashback", bannerImageUrl: "https://img.example/f.jpg", startDateTime: "2026-12-01T11:00:00Z" },
    { id: "later", bannerImageUrl: "https://img.example/l.jpg", startDateTime: "2026-12-31T18:00:00Z" },
    { id: "soon", bannerImageUrl: "https://img.example/s.jpg", startDateTime: "2026-12-24T10:00:00Z" },
    { id: "noposter", startDateTime: "2026-12-25T10:00:00Z" },
  ];
  assert.deepEqual(feedOrder(list, now).map((e) => e.id), ["soon", "noposter", "later", "flashback"]);
  assert.deepEqual(storyEvents(list, 20, now).map((e) => e.id), ["soon", "later", "flashback"]);
});

test("when every event has already started, the most recent ones still show", () => {
  const now = new Date("2026-12-23T21:00:00Z");
  const list = [
    { id: "old", bannerImageUrl: "https://img.example/o.jpg", startDateTime: "2026-12-01T11:00:00Z" },
    { id: "recent", bannerImageUrl: "https://img.example/r.jpg", startDateTime: "2026-12-20T11:00:00Z" },
  ];
  assert.deepEqual(feedOrder(list, now).map((e) => e.id), ["recent", "old"]);
  assert.deepEqual(storyEvents(list, 20, now).map((e) => e.id), ["recent", "old"]);
});

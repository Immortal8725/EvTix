import { test } from "node:test";
import assert from "node:assert/strict";
import { coarsen, kmBetween, outcomeText, parseDigest, readLast, shouldReport, toggleCategory, CATEGORY_CHOICES } from "../src/lib/nearby-alerts";

test("the browser only sends a ~5 km square", () => {
  assert.deepEqual(coarsen(-25.741234, 28.213987), { lat: -25.75, lng: 28.2 });
  const c = coarsen(-26.10761, 28.05672);
  assert.ok(kmBetween(c, { lat: -26.10761, lng: 28.05672 }) < 4);
});

test("report on first visit, then only after moving 20 km or more", () => {
  const pta = coarsen(-25.74, 28.21);
  assert.equal(shouldReport(null, pta), true);
  assert.equal(shouldReport({ ...pta, at: 1 }, coarsen(-25.7487, 28.238)), false);
  assert.equal(shouldReport({ ...pta, at: 1 }, coarsen(-26.1076, 28.0567)), true);
});

test("stored last area is validated", () => {
  assert.equal(readLast(null), null);
  assert.equal(readLast("not json"), null);
  assert.equal(readLast('{"lat":"x"}'), null);
  assert.deepEqual(readLast('{"lat":-25.75,"lng":28.2,"at":5}'), { lat: -25.75, lng: 28.2, at: 5 });
});

test("categories match the browse filters", () => {
  const ids = CATEGORY_CHOICES.map((c) => c.id);
  for (const id of ["music", "nightlife", "religious", "community", "sports"]) assert.ok(ids.includes(id as never));
  assert.deepEqual(toggleCategory(["music"], "comedy"), ["music", "comedy"]);
  assert.deepEqual(toggleCategory(["music", "comedy"], "music"), ["comedy"]);
});

test("digest text splits into events with links and flags external listings", () => {
  const body = [
    "Near Pretoria: 2 events for you",
    "You're near Pretoria. Upcoming events that match what you follow:",
    "• NATANIËL · Sat 12 Dec, 19:00 · Atterbury Theatre · Tickets sold elsewhere (Tickets on Seatme) · an organiser you follow /events/nataniel-abc",
    "• Campus Choir Night · Sun 13 Dec, 19:00 · Aula · your society /events/choir-night",
    "Turn these off any time in Messages > Nearby alerts.",
  ].join("\n");
  const d = parseDigest(body);
  assert.equal(d.title, "Near Pretoria: 2 events for you");
  assert.equal(d.items.length, 2);
  assert.equal(d.items[0].href, "/events/nataniel-abc");
  assert.equal(d.items[0].soldElsewhere, true);
  assert.ok(d.items[0].text.startsWith("NATANIËL"));
  assert.equal(d.items[1].soldElsewhere, false);
  assert.match(d.footer, /Nearby alerts/);
});

test("toast text", () => {
  assert.equal(outcomeText({ enabled: false }), "");
  assert.match(outcomeText({ enabled: true, digest: { sent: true, title: "Near Durban: 1 event for you" } }), /Near Durban/);
  assert.match(outcomeText({ enabled: true, digest: { sent: false, reason: "first_area" } }), /on/);
  assert.equal(outcomeText({ enabled: true, digest: { sent: false, reason: "rate_limited" } }), "");
});

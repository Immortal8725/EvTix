import assert from "node:assert/strict";
import test from "node:test";
import {
  cityPills,
  emptyProfile,
  hasInterest,
  interestStorageKey,
  locationMatch,
  nearestCity,
  parseLocation,
  parseProfile,
  promotePicks,
  rankExplore,
  recordSignal,
  type ExploreEventLike,
} from "../src/lib/explore-interest.js";

const NOW = Date.parse("2026-12-24T10:00:00Z");

const ev = (id: string, o: Partial<ExploreEventLike> = {}): ExploreEventLike => ({
  id,
  slug: id,
  title: id,
  startDateTime: "2027-01-10T18:00:00Z",
  city: "Pretoria",
  category: "community",
  ...o,
});

test("interest is stored per signed-in account and for signed-out visitors", () => {
  assert.equal(interestStorageKey("u1"), "azantix.explore-interest.local.v1:u1");
  assert.equal(interestStorageKey(null), "azantix.explore-interest.local.v1:guest");
  assert.deepEqual(parseProfile("not json"), emptyProfile());
  assert.deepEqual(parseProfile(null), emptyProfile());
});

test("liking an Amapiano event floats matching recommended events up", () => {
  const events = [
    ev("community-1"),
    ev("sports-1", { category: "sports" }),
    ev("amapiano-1", { category: "nightlife", title: "Amapiano After Dark" }),
    ev("amapiano-2", { category: "nightlife", title: "Amapiano Sunday" }),
  ];
  const before = rankExplore(events, emptyProfile(), { mode: "all" }, NOW).map((r) => r.event.id);
  assert.deepEqual(before, ["community-1", "sports-1", "amapiano-1", "amapiano-2"]);
  const p = recordSignal(emptyProfile(), events[2], "like", NOW);
  assert.ok(hasInterest(p));
  const after = rankExplore(events, p, { mode: "all" }, NOW);
  assert.equal(after[0].event.id, "amapiano-1");
  assert.equal(after[1].event.id, "amapiano-2");
  assert.ok(after[1].recommended);
});

test("opening tiles, Interested, Going and organisers all build interest", () => {
  const target = ev("x", { category: "comedy", organiserName: "Laugh Co", venueName: "Civic" });
  let p = emptyProfile();
  p = recordSignal(p, target, "open", NOW);
  p = recordSignal(p, target, "interested", NOW);
  p = recordSignal(p, target, "going", NOW);
  assert.ok(p.categories.comedy > 5);
  assert.ok(p.organisers["laugh co"] > 0);
  assert.ok(p.venues.civic > 0);
  assert.deepEqual(p.interested, ["x"]);
  assert.deepEqual(p.going, ["x"]);
  const liked = recordSignal(p, target, "like", NOW);
  assert.deepEqual(liked.liked, ["x"]);
  assert.deepEqual(recordSignal(liked, target, "unlike", NOW).liked, []);
});

test("upcoming events always rank ahead of past events", () => {
  const events = [
    ev("past-liked", { startDateTime: "2026-12-01T11:00:00Z", category: "nightlife" }),
    ev("later", { startDateTime: "2027-03-01T11:00:00Z", category: "sports" }),
    ev("soon", { startDateTime: "2026-12-25T11:00:00Z" }),
  ];
  const p = recordSignal(emptyProfile(), events[0], "like", NOW);
  const order = rankExplore(events, p, { mode: "all" }, NOW).map((r) => r.event.id);
  assert.equal(order[order.length - 1], "past-liked");
  assert.equal(order[0], "soon");
});

test("rotation changes the order gently without lifting past events", () => {
  const events = Array.from({ length: 20 }, (_, i) => ev("e" + i, { startDateTime: i === 5 ? "2026-12-01T11:00:00Z" : "2027-01-1" + (i % 9) + "T11:00:00Z" }));
  const a = rankExplore(events, emptyProfile(), { mode: "all" }, NOW, 0).map((r) => r.event.id);
  const b = rankExplore(events, emptyProfile(), { mode: "all" }, NOW, 3).map((r) => r.event.id);
  assert.notDeepEqual(a, b);
  assert.equal(b[b.length - 1], "e5");
  const promoted = promotePicks(a, 4);
  assert.equal(promoted.length, a.length);
  assert.deepEqual([...promoted].sort(), [...a].sort());
  assert.notDeepEqual(promoted, a);
});

test("city pills list All SA mains first, then other live cities", () => {
  assert.deepEqual(cityPills([{ city: "Pretoria" }, { city: "Soweto" }, { city: " bloemfontein " }]), [
    "Johannesburg",
    "Pretoria",
    "Cape Town",
    "Durban",
    "Bloemfontein",
    "Soweto",
  ]);
});

test("choosing a city floats that city's events to the top and labels them", () => {
  const events = [
    ev("pta-1"),
    ev("pta-2"),
    ev("cpt-1", { city: "Cape Town", lat: -33.93, lng: 18.42 }),
    ev("jhb-1", { city: "Johannesburg", lat: -26.2, lng: 28.05 }),
  ];
  const cpt = rankExplore(events, emptyProfile(), { mode: "city", city: "Cape Town" }, NOW);
  assert.equal(cpt[0].event.id, "cpt-1");
  assert.equal(cpt[0].pill, "In Cape Town");
  const jhb = rankExplore(events, emptyProfile(), { mode: "city", city: "Johannesburg" }, NOW);
  assert.equal(jhb[0].event.id, "jhb-1");
  assert.equal(jhb[0].pill, "In Johannesburg");
});

test("Near me ranks by distance from GPS and blends with interest", () => {
  const events = [
    ev("far-cpt", { city: "Cape Town", lat: -33.93, lng: 18.42 }),
    ev("pta-near", { lat: -25.75, lng: 28.23 }),
    ev("jhb", { city: "Johannesburg", lat: -26.19, lng: 28.03, category: "nightlife" }),
  ];
  const near = { mode: "near" as const, lat: -25.7479, lng: 28.2293, city: "Pretoria" };
  const ranked = rankExplore(events, emptyProfile(), near, NOW);
  assert.equal(ranked[0].event.id, "pta-near");
  assert.match(ranked[0].pill || "", /^Near you · Pretoria/);
  assert.equal(ranked[ranked.length - 1].event.id, "far-cpt");
  // A liked category still matters next to location: the liked nightlife event in nearby Joburg can rise.
  const p = recordSignal(recordSignal(emptyProfile(), events[2], "like", NOW), events[2], "going", NOW);
  const blended = rankExplore(events, p, near, NOW).map((r) => r.event.id);
  assert.ok(blended.indexOf("jhb") <= 1);
  assert.equal(blended[blended.length - 1], "far-cpt");
});

test("nearest city and remembered location parsing", () => {
  assert.equal(nearestCity({ lat: -33.92, lng: 18.42 }), "Cape Town");
  assert.equal(nearestCity({ lat: -29.85, lng: 31.02 }), "Durban");
  assert.equal(nearestCity({ lat: -25.75, lng: 28.23 }), "Pretoria");
  assert.deepEqual(parseLocation(null), { mode: "all" });
  assert.deepEqual(parseLocation('{"mode":"city","city":"Durban"}'), { mode: "city", city: "Durban" });
  assert.deepEqual(parseLocation('{"mode":"near","lat":-33.9,"lng":18.4,"city":"Cape Town"}'), { mode: "near", lat: -33.9, lng: 18.4, city: "Cape Town" });
  assert.deepEqual(parseLocation("{bad"), { mode: "all" });
  assert.equal(locationMatch(ev("a"), { mode: "all" }).boost, 0);
});

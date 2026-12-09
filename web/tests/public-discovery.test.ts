import { test } from "node:test";
import assert from "node:assert/strict";
import { discoverEvents, discoveryPins, exactPosition, locationChoices, nearDiscovery, type DiscoveryEvent } from "../src/lib/public-discovery";

const event = (id: string, fields: Partial<DiscoveryEvent> = {}): DiscoveryEvent => ({
  id, slug: id, title: "Jazz evening", startDateTime: "2027-01-01T19:00:00+02:00", city: "Mbombela", venueName: "Civic Hall", ...fields,
});
const a = event("a", { lat: -25.4745, lng: 30.9703 });
const b = event("b", { city: " MBOMBELA ", venueName: " Civic   Hall " });
const c = event("c", { city: "Clarens", venueName: "Civic Hall", lat: -28.515, lng: 28.421 });
const d = event("d", { city: "Clarens", venueName: "Studio 11" });

test("city/town and venue choices come from eligible records, even when they have no exact point", () => {
  assert.deepEqual(locationChoices([a, b, c, d], "Clarens"), { cities: ["Clarens", "Mbombela"], venues: ["Civic Hall", "Studio 11"] });
  assert.deepEqual(locationChoices([a, b, c, d], "Mbombela").venues, ["Civic Hall"]);
  assert.deepEqual(locationChoices([c]).venues, []);
  assert.deepEqual(discoverEvents([a, b, c, d], { city: "clarens", venue: "Civic hall" }).map((r) => r.id), ["c"]);
});

test("Search matches title, actual city and venue across plain words", () => {
  assert.deepEqual(discoverEvents([a, b, c, d], { query: "jazz clarens studio" }).map((r) => r.id), ["d"]);
  assert.deepEqual(discoverEvents([a, b], { query: "Sydney" }), []);
});

test("no city centre, missing, non-finite or out-of-country coordinate is used as a pin", () => {
  assert.equal(exactPosition(b), null);
  assert.equal(exactPosition({ lat: NaN, lng: 26 }), null);
  assert.equal(exactPosition({ lat: 0, lng: 0 }), null);
  assert.equal(exactPosition({ lat: -25, lng: null }), null);
  const pins = discoveryPins([a, b, c, d, event("e", { lat: a.lat, lng: a.lng })]);
  assert.deepEqual(pins.map((p) => p.slugs), [["a", "e"], ["c"]]);
  assert.deepEqual(pins.map((p) => [p.lat, p.lng]), [[a.lat, a.lng], [c.lat, c.lng]]);
  assert.deepEqual(nearDiscovery([a, b, c, d], { lat: -25.473, lng: 30.97 }, 5).map((e) => e.id), ["a"]);
});

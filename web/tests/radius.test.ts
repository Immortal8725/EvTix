import { test } from "node:test";
import assert from "node:assert/strict";
import { browse, centreFor, filtersOn } from "../src/lib/browse";
import { distanceLabel, PRETORIA, RADII, radiusCentre, radiusQuery, withinRadius } from "../src/lib/nearby";

const ev = [
  { title: "Hatfield Jazz", city: "Pretoria", country: "ZA", category: "music", lat: -25.7487, lng: 28.2380 },
  { title: "Centurion Braai", city: "Pretoria", country: "ZA", category: "community", lat: -25.8603, lng: 28.1894 },
  { title: "Sandton Lights", city: "Johannesburg", country: "ZA", category: "nightlife", lat: -26.1076, lng: 28.0567 },
  { title: "No pin", city: "Pretoria", country: "ZA", category: "music" },
];

test("chips are 5/10/25/50 km and Any", () => {
  assert.deepEqual(RADII, [5, 10, 25, 50, null]);
});

test("centre: live position, else chosen city, else Pretoria", () => {
  assert.deepEqual(radiusCentre({ lat: -33.9, lng: 18.4 }, "Durban"), [-33.9, 18.4]);
  assert.notDeepEqual(centreFor("Cape Town"), PRETORIA);
  assert.deepEqual(centreFor("all"), PRETORIA);
  assert.deepEqual(centreFor("campus"), PRETORIA);
  assert.deepEqual(radiusCentre(null, "Somewhere"), PRETORIA);
});

test("haversine radius keeps pinned events inside, nearest first", () => {
  const five = withinRadius(ev, PRETORIA, 5);
  assert.deepEqual(five.map((e) => e.title), ["Hatfield Jazz"]);
  assert.ok(five[0].distanceKm! < 2);
  const fifty = withinRadius(ev, PRETORIA, 50);
  assert.deepEqual(fifty.map((e) => e.title), ["Hatfield Jazz", "Centurion Braai", "Sandton Lights"]);
  assert.equal(withinRadius(ev, PRETORIA, null).length, 4);
});

test("radius works with category and city filters", () => {
  assert.deepEqual(browse(ev, "all", "nightlife", "", { radiusKm: 50 }).map((e) => e.title), ["Sandton Lights"]);
  assert.deepEqual(browse(ev, "Pretoria", "all", "", { radiusKm: 10 }).map((e) => e.title), ["Hatfield Jazz"]);
  assert.equal(browse(ev, "all", "all", "", { radiusKm: 5, here: { lat: -26.1, lng: 28.05 } })[0].title, "Sandton Lights");
  assert.ok(filtersOn("all", "all", "", 10));
  assert.ok(!filtersOn("all", "all", "", null));
});

test("distance copy and server query", () => {
  assert.equal(distanceLabel(3.24), "3.2 km away");
  assert.equal(distanceLabel(0.4), "Under 1 km away");
  assert.equal(radiusQuery(PRETORIA, 25), "lat=-25.7479&lng=28.2293&radiusKm=25");
});

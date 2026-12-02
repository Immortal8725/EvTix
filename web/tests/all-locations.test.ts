import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cityBubbles,
  coverageLine,
  groupPins,
  heatSpotsOf,
  placeNote,
  SA_BOUNDS,
  scopeSpots,
  spotVisible,
  type MapSpot,
} from "../src/lib/nearby";

function spot(over: Partial<MapSpot>): MapSpot {
  return {
    slug: "e",
    title: "Event",
    city: "Pretoria",
    venueName: "Venue",
    precision: "exact",
    lat: -25.7532,
    lng: 28.2229,
    interestedCount: 0,
    ...over,
  };
}

const spots: MapSpot[] = [
  spot({ slug: "loftus-1", title: "Bulls", venueName: "Loftus Versfeld" }),
  spot({ slug: "loftus-2", title: "Sundowns", venueName: "Loftus Versfeld", interestedCount: 4 }),
  spot({ slug: "pta-approx", precision: "city", lat: -25.7479, lng: 28.2293 }),
  spot({ slug: "cpt", city: "Cape Town", lat: -33.9, lng: 18.42, venueName: "Cape Town Stadium" }),
  spot({ slug: "dbn-approx", city: "Durban", precision: "city", lat: -29.8587, lng: 31.0218 }),
];

test("all locations keeps every city, not just the saved one", () => {
  assert.equal(scopeSpots(spots, "all").length, 5);
  assert.deepEqual(
    [...new Set(scopeSpots(spots, "all").map((s) => s.city))].sort(),
    ["Cape Town", "Durban", "Pretoria"],
  );
});

test("a city view keeps one city, and a distance narrows it further", () => {
  assert.equal(scopeSpots(spots, "city", { city: "pretoria" }).length, 3);
  const near = scopeSpots(spots, "city", { city: "Pretoria", radiusKm: 5 });
  assert.equal(near.length, 3);
  assert.ok(near.every((s) => s.distanceKm! <= 5));
});

test("near me is a distance filter around this visit's position", () => {
  const here = { lat: -33.92, lng: 18.43 };
  assert.deepEqual(scopeSpots(spots, "here", { here }).map((s) => s.slug), ["cpt"]);
  assert.equal(scopeSpots(spots, "here", { here, radiusKm: 2000 }).length, 5);
  // without a position the view falls back to everything rather than showing nothing
  assert.equal(scopeSpots(spots, "here", { here: null }).length, 5);
});

test("pins only for exact points, grouped per venue; city-centre points stay on the heat layer", () => {
  const pins = groupPins(spots);
  assert.equal(pins.length, 2);
  const loftus = pins.find((p) => p.venueName === "Loftus Versfeld")!;
  assert.equal(loftus.events, 2);
  assert.equal(loftus.interested, 4);
  assert.deepEqual(loftus.slugs, ["loftus-1", "loftus-2"]);
  assert.ok(!pins.some((p) => p.slugs.includes("pta-approx") || p.slugs.includes("dbn-approx")));
});

test("heat covers exact and city-centre events, warmer with interest", () => {
  const heat = heatSpotsOf(spots);
  assert.equal(heat.length, 5);
  assert.equal(heat[0].weight, 1);
  assert.equal(heat[1].weight, 5);
});

test("city bubbles count every event in a city, exact or not", () => {
  const bubbles = cityBubbles(spots, [{ city: "Pretoria", count: 3, exact: 2, approximate: 1, lat: -25.7479, lng: 28.2293 }]);
  const pta = bubbles.find((b) => b.city === "Pretoria")!;
  assert.equal(pta.count, 3);
  assert.equal(pta.lat, -25.7479);
  assert.equal(bubbles.length, 3);
});

test("campus-only events still follow the campus rules", () => {
  const gated = spot({ slug: "g", campusOnly: true, campus: "Wits" });
  assert.equal(spotVisible(gated, false, "", ""), false);
  assert.equal(spotVisible(gated, true, "UCT", ""), false);
  assert.equal(spotVisible(gated, true, "Wits", ""), true);
  assert.equal(spotVisible(spots[0], false, "", ""), true);
});

test("honest labels for events with no pinned venue", () => {
  assert.match(placeNote(spots[2]), /city centre/);
  assert.equal(placeNote(spots[0]), "");
  assert.equal(
    coverageLine({ total: 292, exact: 200, approximate: 80, unmapped: 12 }, 3),
    "292 upcoming events in 3 cities. 200 at the venue, 80 at the city centre (heat only), 12 not placed.",
  );
  assert.equal(coverageLine({ total: 1, exact: 1, approximate: 0, unmapped: 0 }, 1), "1 upcoming event in 1 city. 1 at the venue, 0 at the city centre (heat only).");
});

test("the country view box covers every South African city", () => {
  const [[s, w], [n, e]] = SA_BOUNDS;
  for (const [lat, lng] of [[-33.9249, 18.4241], [-29.8587, 31.0218], [-23.9045, 29.4689], [-26.2041, 28.0473]]) {
    assert.ok(lat > s && lat < n && lng > w && lng < e);
  }
});

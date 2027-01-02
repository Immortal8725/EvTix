import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_RADIUS_KM,
  LOCATION_PRIVACY_NOTE,
  MIN_LOCAL_EVENTS,
  RADIUS_OPTIONS,
  canonicalCity,
  effectiveRadius,
  eventsGeoQuery,
  parseStoredLocation,
  partitionByLocation,
  resolveInitialLocation,
  roundCoord,
  type ExploreEventLike,
} from "../src/lib/explore-interest.js";
import { detectIpLocation } from "../src/lib/geo-ip.js";

const makeHeaders = (map: Record<string, string>) => ({
  get(name: string) {
    const k = name.toLowerCase();
    for (const [key, val] of Object.entries(map)) {
      if (key.toLowerCase() === k) return val;
    }
    return null;
  },
});

const ev = (id: string, o: Partial<ExploreEventLike> = {}): ExploreEventLike => ({
  id,
  slug: id,
  title: id,
  startDateTime: "2027-01-10T18:00:00Z",
  city: "Johannesburg",
  category: "community",
  ...o,
});

test("Vercel IP geolocation snaps to known SA cities and rounds coords (POPIA)", () => {
  const jhb = detectIpLocation(makeHeaders({ "x-vercel-ip-city": "Johannesburg", "x-vercel-ip-latitude": "-26.2041", "x-vercel-ip-longitude": "28.0473" }));
  assert.deepEqual(jhb, { city: "Johannesburg", lat: -26.2, lng: 28.05, source: "ip" });

  const cpt = detectIpLocation(makeHeaders({ "x-vercel-ip-city": "Cape%20Town" }));
  assert.equal(cpt?.city, "Cape Town");
  assert.equal(cpt?.lat, -33.92);
  assert.equal(cpt?.lng, 18.42);

  // Alias resolution (Tshwane -> Pretoria)
  const pta = detectIpLocation(makeHeaders({ "x-vercel-ip-city": "Tshwane" }));
  assert.equal(pta?.city, "Pretoria");

  // Unknown suburb snaps via IP coordinates to nearest SA city
  const snapped = detectIpLocation(makeHeaders({ "x-vercel-ip-city": "SmallSuburb", "x-vercel-ip-latitude": "-29.8512", "x-vercel-ip-longitude": "31.0199" }));
  assert.equal(snapped?.city, "Durban");

  // No headers -> null
  assert.equal(detectIpLocation(makeHeaders({})), null);
});

test("POPIA: coordinates are rounded to ~2 decimal places before storing or sending", () => {
  assert.equal(roundCoord(-26.204189), -26.2);
  assert.equal(roundCoord(28.047312), 28.05);
  const parsed = parseStoredLocation(JSON.stringify({ mode: "near", lat: -26.204189, lng: 28.047312, city: "Johannesburg", radiusKm: 50 }));
  assert.deepEqual(parsed, { mode: "near", lat: -26.2, lng: 28.05, city: "Johannesburg", radiusKm: 50 });
  const q = eventsGeoQuery({ mode: "near", lat: -26.204189, lng: 28.047312, city: "Johannesburg", radiusKm: 50 });
  assert.match(q, /lat=-26.20/);
  assert.match(q, /lng=28.05/);
  assert.match(q, /radiusKm=50/);
  assert.match(q, /includeNearby=true/);
  assert.ok(LOCATION_PRIVACY_NOTE.includes("stays on your phone"));
});

test("Explicit user choice in localStorage beats IP guess; default radius is 40 km", () => {
  const ip = { city: "Johannesburg", lat: -26.2, lng: 28.05, source: "ip" as const };
  assert.deepEqual(resolveInitialLocation(null, ip), { mode: "city", city: "Johannesburg", radiusKm: DEFAULT_RADIUS_KM });
  assert.deepEqual(resolveInitialLocation(JSON.stringify({ mode: "all" }), ip), { mode: "all" });
  assert.deepEqual(resolveInitialLocation(JSON.stringify({ mode: "city", city: "Cape Town", radiusKm: 100 }), ip), {
    mode: "city",
    city: "Cape Town",
    radiusKm: 100,
  });
  assert.deepEqual(resolveInitialLocation(null, null), { mode: "all" });
  assert.equal(effectiveRadius({ mode: "city", city: "Pretoria" }), 40);
  assert.equal(effectiveRadius({ mode: "all" }), null);
  assert.deepEqual(RADIUS_OPTIONS.map((o) => o.label), ["My city", "50 km", "100 km", "All SA"]);
});

test("40 km default keeps Joburg and Pretoria separate; < 6 local events populates nearby cities by distance", () => {
  const events = [
    ev("jhb-1", { city: "Johannesburg", lat: -26.2, lng: 28.05 }),
    ev("sandton-unpinned", { city: "Sandton", lat: null, lng: null }),
    ev("pta-1", { city: "Pretoria", lat: -25.75, lng: 28.23 }),
    ev("dbn-1", { city: "Durban", lat: -29.86, lng: 31.02 }),
    ev("cpt-1", { city: "Cape Town", lat: -33.92, lng: 18.42 }),
  ];

  // 40 km around Joburg: Joburg + Sandton inside; Pretoria, Durban, Cape Town outside (sorted by distance!)
  const p40 = partitionByLocation(events, { mode: "city", city: "Johannesburg", radiusKm: 40 }, MIN_LOCAL_EVENTS);
  assert.deepEqual(p40.local.map((e) => e.id), ["jhb-1", "sandton-unpinned"]);
  assert.deepEqual(p40.nearby.map((e) => e.id), ["pta-1", "dbn-1", "cpt-1"]);

  // Widen to 100 km: Pretoria (~54 km) moves into local!
  const p100 = partitionByLocation(events, { mode: "city", city: "Johannesburg", radiusKm: 100 }, MIN_LOCAL_EVENTS);
  assert.deepEqual(p100.local.map((e) => e.id), ["jhb-1", "sandton-unpinned", "pta-1"]);
  assert.deepEqual(p100.nearby.map((e) => e.id), ["dbn-1", "cpt-1"]);

  // When >= 6 local events exist, nearby fallback stays empty so infinite scroll loops locally only.
  const manyLocal = Array.from({ length: 6 }, (_, i) => ev("j" + i, { city: "Johannesburg", lat: -26.2, lng: 28.05 }));
  const full = partitionByLocation([...manyLocal, ev("pta-far", { city: "Pretoria", lat: -25.75, lng: 28.23 })], {
    mode: "city",
    city: "Johannesburg",
    radiusKm: 40,
  });
  assert.equal(full.local.length, 6);
  assert.equal(full.nearby.length, 0);
  assert.equal(canonicalCity("Joburg"), "Johannesburg");
});

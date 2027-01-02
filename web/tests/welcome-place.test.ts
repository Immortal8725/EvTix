import assert from "node:assert/strict";
import test from "node:test";
import { parseStoredLocation, eventsGeoQuery, resolveInitialLocation } from "../src/lib/explore-interest.js";
import {
  cleanPlaceName,
  gpsLocation,
  pickGooglePlace,
  pickNominatimPlace,
  roundedPoint,
  shouldAutoUseGps,
  welcomeFor,
  withPlaceName,
} from "../src/lib/welcome-place.js";

test("Nominatim prefers suburb, then village or town, then city", () => {
  assert.equal(pickNominatimPlace({ address: { suburb: "Maboneng", city: "Johannesburg" } }), "Maboneng");
  assert.equal(pickNominatimPlace({ address: { village: "Vleifontein", city: "Makhado Local Municipality" } }), "Vleifontein");
  assert.equal(pickNominatimPlace({ address: { town: "Louis Trichardt", city: "Polokwane" } }), "Louis Trichardt");
  assert.equal(pickNominatimPlace({ address: { city: "Polokwane" } }), "Polokwane");
  assert.equal(pickNominatimPlace({ addresstype: "village", name: "Vleifontein", address: {} }), "Vleifontein");
});

test("Nominatim skips administrative wards and shortens municipality names", () => {
  assert.equal(pickNominatimPlace({ address: { suburb: "Polokwane Ward 21", city: "Polokwane Local Municipality" } }), "Polokwane");
  assert.equal(pickNominatimPlace({ address: { suburb: "Durban Ward 3", town: "Umhlanga", city: "Durban" } }), "Umhlanga");
  assert.equal(cleanPlaceName("City of Cape Town"), "Cape Town");
  assert.equal(cleanPlaceName("0000"), null);
  assert.equal(cleanPlaceName("3C9P+2H"), null);
});

test("Google picks sublocality before locality and city across results", () => {
  const c = (long_name: string, ...types: string[]) => ({ long_name, types });
  assert.equal(pickGooglePlace({ results: [
    { address_components: [c("Johannesburg", "locality", "political")] },
    { address_components: [c("Sandton", "sublocality_level_1", "sublocality", "political")] },
  ] }), "Sandton");
  assert.equal(pickGooglePlace({ results: [{ address_components: [
    c("Makhado", "administrative_area_level_2"), c("Vleifontein", "locality"),
  ] }] }), "Vleifontein");
  assert.equal(pickGooglePlace({ results: [{ address_components: [c("Makhado", "administrative_area_level_2")] }] }), "Makhado");
});

test("missing or malformed geocoder responses return no place", () => {
  for (const v of [null, undefined, "bad", {}, { error: "Unable to geocode" }, { results: [] }]) {
    assert.equal(pickNominatimPlace(v), null);
    assert.equal(pickGooglePlace(v), null);
  }
  assert.equal(pickNominatimPlace({ address: { state: "Limpopo", country: "South Africa" } }), null);
});

test("reverse-geocoding coordinates are rounded and validated", () => {
  assert.deepEqual(roundedPoint(-23.12678, 29.45678), { lat: -23.13, lng: 29.46 });
  assert.equal(roundedPoint(91, 29), null);
  assert.equal(roundedPoint(-23, 181), null);
  assert.equal(roundedPoint(Number.NaN, 29), null);
  assert.equal(roundedPoint("-23", 29), null);
});

test("GPS replaces the IP city and caches the resolved place with the saved location", () => {
  const ip = resolveInitialLocation(null, { city: "Durban", lat: -29.86, lng: 31.02 });
  assert.deepEqual(welcomeFor(ip), { title: "Welcome to Durban", offerGps: true });
  assert.deepEqual(welcomeFor(ip, { denied: true }), { title: "Welcome to Durban", offerGps: false });

  const gps = gpsLocation({ lat: -23.12678, lng: 29.45678 }, 40, null);
  assert.equal(gps.mode, "near");
  assert.equal(gps.lat, -23.13);
  assert.equal(gps.lng, 29.46);
  assert.deepEqual(welcomeFor(gps, { pending: true }), { title: "Welcome", offerGps: false });
  assert.deepEqual(welcomeFor(gps), { title: "Welcome to Polokwane", offerGps: false });
  assert.equal(withPlaceName(gps, gps, null), gps);

  const named = withPlaceName(gps, { lat: gps.lat, lng: gps.lng }, "Vleifontein");
  assert.deepEqual(welcomeFor(named), { title: "Welcome to Vleifontein", offerGps: false });
  const restored = parseStoredLocation(JSON.stringify(named));
  assert.deepEqual(restored, named);
  const q = new URLSearchParams(eventsGeoQuery(named));
  assert.equal(q.get("lat"), "-23.13");
  assert.equal(q.get("lng"), "29.46");
  assert.equal(q.get("city"), gps.city);
  assert.equal(named.mode === "near" && named.city, gps.city);

  const again = gpsLocation({ lat: -23.129, lng: 29.461 }, 50, restored);
  assert.equal(again.placeName, "Vleifontein");
  assert.equal(again.radiusKm, 50);
  const moved = gpsLocation({ lat: -26.2, lng: 28.05 }, 40, restored);
  assert.equal(moved.placeName, undefined);
});

test("a late geocoder answer does not overwrite a newer choice; All SA hides the banner", () => {
  const manual = { mode: "city" as const, city: "Cape Town" };
  assert.equal(withPlaceName(manual, { lat: -23.13, lng: 29.46 }, "Vleifontein"), manual);
  assert.equal(shouldAutoUseGps(null), true);
  assert.equal(shouldAutoUseGps({ mode: "near", lat: -23.13, lng: 29.46, city: "Polokwane" }), true);
  assert.equal(shouldAutoUseGps(manual), false);
  assert.equal(shouldAutoUseGps({ mode: "all" }), false);
  assert.equal(welcomeFor({ mode: "all" }), null);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGoogleMapsInput, sanitizeGoogleMapsUrl, buildDirectionsUrl, buildMapPinUrl } from "../src/lib/maps";

test("parses plain coordinates and rejects out-of-range ones", () => {
  assert.deepEqual(parseGoogleMapsInput("-25.7479, 28.2293"), { lat: -25.7479, lng: 28.2293 });
  assert.deepEqual(parseGoogleMapsInput("  -33.9,18.4 "), { lat: -33.9, lng: 18.4 });
  assert.equal(parseGoogleMapsInput("91, 10"), null);
  assert.equal(parseGoogleMapsInput("-25, 181"), null);
  assert.equal(parseGoogleMapsInput(""), null);
  assert.equal(parseGoogleMapsInput("Loftus Versfeld"), null);
});

test("extracts coordinates from Google Maps link shapes", () => {
  assert.deepEqual(parseGoogleMapsInput("https://www.google.com/maps/place/Loftus/@-25.7533,28.2229,17z"), { lat: -25.7533, lng: 28.2229 });
  assert.deepEqual(parseGoogleMapsInput("https://maps.google.com/?q=-25.7479,28.2293"), { lat: -25.7479, lng: 28.2293 });
  assert.deepEqual(parseGoogleMapsInput("https://www.google.com/maps/search/?api=1&query=-25.7479%2C28.2293"), { lat: -25.7479, lng: 28.2293 });
  assert.deepEqual(parseGoogleMapsInput("https://www.google.com/maps/dir/?api=1&destination=-25.7479,28.2293"), { lat: -25.7479, lng: 28.2293 });
  assert.deepEqual(parseGoogleMapsInput("https://maps.google.com/?ll=-25.7,28.2"), { lat: -25.7, lng: 28.2 });
  assert.deepEqual(
    parseGoogleMapsInput("https://www.google.com/maps/place/X/@-25.1,28.1,17z/data=!3m1!4b1!4m5!3m4!1s0x0:0x0!8m2!3d-25.75!4d28.22"),
    { lat: -25.75, lng: 28.22 },
  );
});

test("short share links and unrelated links give no coordinates", () => {
  assert.equal(parseGoogleMapsInput("https://maps.app.goo.gl/abc123"), null);
  assert.equal(parseGoogleMapsInput("https://evil.com/maps/@-25.7,28.2"), null);
});

test("sanitizeGoogleMapsUrl only allows safe https Google Maps hosts", () => {
  for (const ok of [
    "https://maps.google.com/?q=1,2",
    "https://www.google.com/maps/place/X",
    "https://google.com/maps",
    "https://maps.app.goo.gl/abc",
    "https://goo.gl/maps/xyz",
    "https://g.page/venue",
  ]) assert.equal(sanitizeGoogleMapsUrl(ok), ok);
  for (const bad of [
    "http://maps.google.com/?q=1,2",
    "javascript:alert(1)",
    "https://www.google.com/search?q=x",
    "https://goo.gl/other",
    "https://evil.com/?u=https://maps.google.com",
    "https://maps.google.com.evil.com/",
  ]) assert.equal(sanitizeGoogleMapsUrl(bad), null, bad);
});

test("buildDirectionsUrl prefers pin, then safe link, then venue search", () => {
  assert.equal(buildDirectionsUrl({ latitude: -25.7, longitude: 28.2 }), "https://www.google.com/maps/dir/?api=1&destination=-25.7,28.2");
  assert.equal(buildDirectionsUrl({ latitude: "-25.7", longitude: "28.2", mapsUrl: "https://maps.app.goo.gl/abc" }), "https://www.google.com/maps/dir/?api=1&destination=-25.7,28.2");
  assert.equal(buildDirectionsUrl({ mapsUrl: "https://maps.app.goo.gl/abc", venue: "Loftus" }), "https://maps.app.goo.gl/abc");
  assert.equal(buildDirectionsUrl({ mapsUrl: "javascript:alert(1)", venue: "Loftus", city: "Pretoria" }), "https://www.google.com/maps/search/?api=1&query=Loftus%2C%20Pretoria");
  assert.equal(buildDirectionsUrl({ city: "Pretoria" }), "https://www.google.com/maps/search/?api=1&query=Pretoria");
  assert.equal(buildDirectionsUrl({}), null);
  assert.equal(buildDirectionsUrl({ latitude: 120, longitude: 28.2 }), null);
});

test("buildMapPinUrl drops a pin or falls back", () => {
  assert.equal(buildMapPinUrl({ latitude: -25.7, longitude: 28.2 }), "https://www.google.com/maps/search/?api=1&query=-25.7,28.2");
  assert.equal(buildMapPinUrl({ mapsUrl: "https://goo.gl/maps/xyz" }), "https://goo.gl/maps/xyz");
  assert.equal(buildMapPinUrl({ venue: "Sandton Sky Lounge", city: "Johannesburg" }), "https://www.google.com/maps/search/?api=1&query=Sandton%20Sky%20Lounge%2C%20Johannesburg");
  assert.equal(buildMapPinUrl({}), null);
});

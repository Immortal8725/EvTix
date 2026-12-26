import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  SECTORS,
  SECTOR_CREATE_OPTIONS,
  parseSectorParams,
  placeEvent,
  placeShop,
  sectorForLegacyCategory,
  sectorPillLabel,
} from "../src/lib/sectors";

const src = (p: string) => readFileSync(join(__dirname, "..", "..", p), "utf8");

test("there are exactly 5 sectors with the agreed labels, sub-categories and one tailored action", () => {
  assert.deepEqual(SECTORS.map((s) => s.slug), ["events", "restaurants", "services", "shops", "churches"]);
  assert.deepEqual(SECTORS.map((s) => s.label), [
    "Events & Activities", "Restaurants & Lounges", "Services", "Shops", "Churches & Faith",
  ]);
  assert.deepEqual(SECTORS.map((s) => s.cta), ["Get tickets", "Reserve a table", "Request a quote", "Browse & save", "RSVP / Follow"]);
  const subs = Object.fromEntries(SECTORS.map((s) => [s.slug, s.subcategories.map((x) => x.label)]));
  assert.deepEqual(subs.events, ["Concerts & Live", "Parties & Nightlife", "Weddings & Private", "Activities & Hangouts", "Sports & Fitness"]);
  assert.deepEqual(subs.restaurants, ["Fine Dining", "Lounges & Bars", "Shisanyama", "Cafés & Bakeries", "Fast Casual"]);
  assert.deepEqual(subs.services, ["Events & Media", "Catering & Decor", "Beauty & Hair", "Home & Everyday", "Transport & Logistics"]);
  assert.deepEqual(subs.shops, ["Fashion & Streetwear", "Beauty & Hair", "Food & Treats", "Tech & Phones", "Home & Decor", "Event Supplies"]);
  assert.deepEqual(subs.churches, ["Sunday Services", "Worship Nights", "Conferences & Crusades", "Youth & Young Adults", "Community Outreach"]);
});

test("existing listings slot into the right sector automatically", () => {
  assert.deepEqual(placeEvent({ category: "tickets", subcategory: "concerts-amapiano", title: "Amapiano Live" }), { sector: "events", subCategory: "concerts-live" });
  assert.deepEqual(placeEvent({ category: "tickets", subcategory: "nightlife-rooftops", title: "Rooftop" }), { sector: "events", subCategory: "parties-nightlife" });
  assert.deepEqual(placeEvent({ category: "tickets", subcategory: null, title: "Thabo & Lerato Wedding Reception" }), { sector: "events", subCategory: "weddings-private" });
  assert.deepEqual(placeEvent({ category: "activities", subcategory: "outdoors-fitness", title: "Saturday Hike" }), { sector: "events", subCategory: "sports-fitness" });
  assert.deepEqual(placeEvent({ category: "activities", subcategory: "social-family", title: "Board Game Night" }), { sector: "events", subCategory: "activities-hangouts" });
  assert.equal(placeEvent({ category: "churches", subcategory: "gospel-concerts", title: "Gospel Praise Night" }).subCategory, "worship-nights");
  assert.equal(placeEvent({ category: "churches", subcategory: "sunday-worship", title: "Sunday Service" }).sector, "churches");

  assert.equal(placeShop({ category: "services", subcategory: "djs-live-bands", shopType: "SERVICES", name: "DJ Spin" }).subCategory, "events-media");
  assert.deepEqual(placeShop({ category: "catering", subcategory: "decor", shopType: "CATERING", name: "Elegant Decor" }), { sector: "services", subCategory: "catering-decor" });
  assert.deepEqual(placeShop({ category: "beauty", subcategory: "barbers", shopType: "SERVICES", name: "Fresh Fades" }), { sector: "services", subCategory: "beauty-hair" });
  assert.deepEqual(placeShop({ category: "food", subcategory: "shisanyama-braai", shopType: "FOOD_MENU", name: "Kasi Shisanyama" }), { sector: "restaurants", subCategory: "shisanyama" });
  assert.equal(placeShop({ category: "food", subcategory: null, shopType: "FOOD_MENU", name: "The Lounge Restaurant" }).sector, "restaurants");
  assert.deepEqual(placeShop({ category: "food", subcategory: "kota-street-food", shopType: "FOOD_MENU", name: "Kota Kings" }), { sector: "shops", subCategory: "food-treats" });
  assert.deepEqual(placeShop({ category: "fashion", subcategory: null, shopType: "PRODUCTS", name: "Street Drip" }), { sector: "shops", subCategory: "fashion-streetwear" });
  // Owner's stored choice wins over automatic placement.
  assert.deepEqual(
    placeShop({ category: "food", shopType: "FOOD_MENU", name: "Kota Kings", storedSector: "restaurants", storedSubCategory: "fast-casual" }),
    { sector: "restaurants", subCategory: "fast-casual" },
  );
  assert.equal(sectorPillLabel({ sector: "restaurants", subCategory: "shisanyama" }), "Restaurants · Shisanyama");
});

test("sector URL params work and older ?cat= links map onto a sector", () => {
  assert.deepEqual(parseSectorParams(new URLSearchParams("sector=restaurants&subCategory=shisanyama")), { sector: "restaurants", subCategory: "shisanyama" });
  assert.deepEqual(parseSectorParams(new URLSearchParams("sector=shops&subCategory=fine-dining")), { sector: "shops", subCategory: "" });
  assert.deepEqual(parseSectorParams(new URLSearchParams("sector=nope")), { sector: "", subCategory: "" });
  assert.equal(parseSectorParams(new URLSearchParams("cat=tickets")).sector, "events");
  assert.equal(sectorForLegacyCategory("catering"), "services");
  assert.equal(sectorForLegacyCategory("churches"), "churches");
});

test("Create and Sell sheets show the 5 one-tap sector options", () => {
  assert.deepEqual(SECTOR_CREATE_OPTIONS.map((o) => o.label), [
    "Event or RSVP", "Restaurant or Lounge", "Service", "Shop", "Church or Ministry",
  ]);
  assert.match(src("src/components/create-sheet.tsx"), /SECTOR_CREATE_OPTIONS/);
  assert.match(src("src/components/market-browse.tsx"), /SECTOR_CREATE_OPTIONS/);
  assert.match(src("src/components/market-browse.tsx"), /<SectorPills/);
  assert.match(src("src/components/shops-directory.tsx"), /<SectorPills/);
  assert.match(src("src/components/explore-grid.tsx"), /<SectorPills/);
  assert.match(src("src/components/listing-manager.tsx"), /sector-subcategory-chips/);
  assert.match(src("src/app/rsvp/new/page.tsx"), /Recurring service schedule/);
});

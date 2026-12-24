import test from "node:test";
import assert from "node:assert/strict";
import {
  MARKET_CATEGORIES,
  classifyEvent,
  classifyShop,
  dateWindow,
  defaultMarketCategoryForShopType,
  eventToListing,
  filterMarketListings,
  formatItemMarketCategory,
  marketCategoryCounts,
  marketHref,
  marketParamsToQuery,
  parseItemMarketCategory,
  parseMarketParams,
  shopToListing,
  smartFiltersFor,
  EMPTY_MARKET_FILTERS,
  type MarketFilters,
} from "../src/lib/market-categories";

const f = (patch: Partial<MarketFilters>): MarketFilters => ({ ...EMPTY_MARKET_FILTERS, ...patch });

test("taxonomy has the 7 canonical categories with their subcategories", () => {
  assert.deepEqual(MARKET_CATEGORIES.map((c) => c.slug), ["tickets", "food", "catering", "beauty", "services", "fashion", "goods"]);
  assert.deepEqual(MARKET_CATEGORIES.map((c) => c.label), [
    "Tickets & Events", "Food & Drinks", "Catering & Event Backup", "Beauty & Grooming", "Skills & Services", "Fashion & Merch", "Local Shops & Goods",
  ]);
  const subs = Object.fromEntries(MARKET_CATEGORIES.map((c) => [c.slug, c.subcategories.map((s) => s.label)]));
  assert.deepEqual(subs.tickets, ["Concerts & Amapiano", "Festivals", "Nightlife & Rooftops", "Church & Gospel", "Comedy & Theatre", "Sport & Campus", "VIP Tables"]);
  assert.deepEqual(subs.food, ["Shisanyama & Braai", "Kota & Street Food", "Home Kitchens & Meals", "Cakes & Bakery", "Platters & Drinks"]);
  assert.deepEqual(subs.catering, ["Full Event Catering", "Urgent Backup", "Mobile Bars", "Decor", "Tents & Sound Hire"]);
  assert.deepEqual(subs.beauty, ["Barbers", "Hair Salons & Braiding", "Nails & Lashes", "Event & Bridal Makeup"]);
  assert.deepEqual(subs.services, ["Sewing & Tailoring", "Photography & Video", "DJs & Live Bands", "MCs & Event Crew", "Printing & Design", "General Trades"]);
  assert.deepEqual(subs.fashion, ["Event Merch & Streetwear", "Custom & Traditional Wear", "Sneakers & Accessories", "Preloved / Thrift"]);
  assert.deepEqual(subs.goods, ["Gifts & Hampers", "Beauty Products", "Tech & Accessories", "Pantry & Spices", "Campus Essentials"]);
  for (const c of MARKET_CATEGORIES) {
    assert.ok(c.icon);
    assert.equal(new Set(c.subcategories.map((s) => s.slug)).size, c.subcategories.length, "unique subcategory slugs in " + c.slug);
  }
});

test("events are classified into Tickets & Events with a matching subcategory", () => {
  assert.equal(classifyEvent({ title: "Amapiano Balcony", category: "music" }).subcategory, "concerts-amapiano");
  assert.equal(classifyEvent({ title: "Sunday Worship", category: "religious" }).subcategory, "church-gospel");
  assert.equal(classifyEvent({ title: "Rooftop Fridays", category: "nightlife" }).subcategory, "nightlife-rooftops");
  assert.equal(classifyEvent({ title: "VIP tables night", category: "nightlife" }).subcategory, "vip-tables");
  assert.equal(classifyEvent({ title: "Comedy night", category: "community" }).subcategory, "comedy-theatre");
  assert.equal(classifyEvent({ title: "Campus Fest", category: "community" }).subcategory, "festivals");
  assert.equal(classifyEvent({ title: "Campus Fest", category: "community" }).category, "tickets");
  // deterministic
  assert.deepEqual(classifyEvent({ title: "Anything", category: "sports" }), classifyEvent({ title: "Anything", category: "sports" }));
});

test("shops are classified into one primary Market category", () => {
  const cater = classifyShop({ name: "Kasi Flame Rapid Catering", shopType: "CATERING", bio: "Event catering with emergency backup kitchen readiness.", urgentAvailable: true });
  assert.equal(cater.category, "catering");
  assert.ok(cater.tags.includes("urgent-backup"));

  const food = classifyShop({ name: "Mama's Kota & Shisanyama", shopType: "FOOD_MENU", bio: "Flame-grilled platters, loaded kotas." });
  assert.equal(food.category, "food");
  assert.ok(food.tags.includes("kota-street-food"));

  assert.equal(classifyShop({ name: "Crown Fades & Salon Studio", shopType: "SERVICES", bio: "Skin fades, beard sculpting, braids." }).category, "beauty");
  assert.equal(classifyShop({ name: "Lerato Nails", shopType: "SERVICES", bio: "Nails and lashes" }).subcategory, "nails-lashes");
  assert.equal(classifyShop({ name: "Stitch by Naledi Tailoring", shopType: "SERVICES", bio: "Custom event outfits, alterations, hemming." }).subcategory, "sewing-tailoring");
  assert.equal(classifyShop({ name: "Thrift Kings", shopType: "PRODUCTS", bio: "Preloved sneakers" }).category, "fashion");
  assert.equal(classifyShop({ name: "Gift Box Co", shopType: "PRODUCTS", bio: "Hampers and gifts" }).category, "goods");
  // tagline and item categories are used too
  assert.equal(classifyShop({ name: "Studio", shopType: "SERVICES", tagline: "Wedding photography and video" }).subcategory, "photography-video");
  assert.equal(classifyShop({ name: "Plain shop", shopType: "SERVICES", items: [{ category: "DJ sets" }] }).category, "services");
});

const NOW = new Date("2026-12-24T10:00:00+02:00"); // Thursday

const listings = [
  eventToListing({ id: "e1", slug: "amapiano", title: "Amapiano night", category: "music", city: "Johannesburg", startDateTime: "2026-12-26T20:00:00+02:00", fromPrice: 150 }),
  eventToListing({ id: "e2", slug: "gospel", title: "Gospel Sunday", category: "religious", city: "Pretoria", startDateTime: "2026-12-27T16:00:00+02:00", fromPrice: 0 }),
  eventToListing({ id: "e3", slug: "nye", title: "New Year concert", category: "music", city: "Durban", startDateTime: "2026-12-31T20:00:00+02:00", fromPrice: 400 }),
  shopToListing({ id: "s1", slug: "kota", name: "Kota Spot", shopType: "FOOD_MENU", bio: "Kotas with customisable add-ons", city: "Pretoria", minPriceCents: 4500 }),
  shopToListing({ id: "s2", slug: "cater", name: "Big Catering", shopType: "CATERING", bio: "Event catering", city: "Pretoria", maxGuests: 400, urgentAvailable: true }),
  shopToListing({ id: "s3", slug: "small-cater", name: "Small Catering", shopType: "CATERING", bio: "Event catering", city: "Pretoria", maxGuests: 60 }),
  shopToListing({ id: "s4", slug: "barber", name: "City Barbers", shopType: "SERVICES", bio: "Fades and mobile house calls", city: "Johannesburg", minPriceCents: 10000, ratingAvg: 4.8, ratingCount: 10 }),
  shopToListing({ id: "s5", slug: "thrift", name: "Thrift Lane", shopType: "PRODUCTS", bio: "Preloved streetwear", city: "Johannesburg", minPriceCents: 9000 }),
];

test("category and subcategory filters narrow the unified list", () => {
  assert.equal(filterMarketListings(listings, f({}), NOW).length, listings.length);
  assert.deepEqual(filterMarketListings(listings, f({ cat: "tickets" }), NOW).map((l) => l.id), ["event-e1", "event-e2", "event-e3"]);
  assert.deepEqual(filterMarketListings(listings, f({ cat: "tickets", sub: "church-gospel" }), NOW).map((l) => l.id), ["event-e2"]);
  assert.deepEqual(filterMarketListings(listings, f({ cat: "catering" }), NOW).map((l) => l.id), ["shop-s2", "shop-s3"]);
  assert.deepEqual(filterMarketListings(listings, f({ cat: "catering", sub: "urgent-backup" }), NOW).map((l) => l.id), ["shop-s2"]);
  assert.deepEqual(filterMarketListings(listings, f({ q: "kota" }), NOW).map((l) => l.id), ["shop-s1"]);
  assert.equal(filterMarketListings(listings, f({ city: "durban" }), NOW).length, 1);
  const counts = marketCategoryCounts(listings, f({}), NOW);
  assert.equal(counts.all, listings.length);
  assert.equal(counts.tickets, 3);
  assert.equal(counts.beauty, 1);
});

test("smart filters are category-aware", () => {
  assert.deepEqual(smartFiltersFor("tickets"), ["when", "maxPrice"]);
  assert.deepEqual(smartFiltersFor("food"), ["addons"]);
  assert.deepEqual(smartFiltersFor("catering"), ["guests", "urgent"]);
  assert.deepEqual(smartFiltersFor("beauty"), ["houseCall", "budget", "rated"]);
  assert.deepEqual(smartFiltersFor("services"), ["houseCall", "budget", "rated"]);
  assert.deepEqual(smartFiltersFor("fashion"), ["condition", "nearby"]);
  assert.deepEqual(smartFiltersFor("goods"), ["condition", "nearby"]);
  assert.deepEqual(smartFiltersFor(""), []);

  // tickets: date window and max price
  assert.deepEqual(filterMarketListings(listings, f({ cat: "tickets", when: "weekend" }), NOW).map((l) => l.id), ["event-e1", "event-e2"]);
  assert.deepEqual(filterMarketListings(listings, f({ cat: "tickets", when: "week" }), NOW).map((l) => l.id), ["event-e1", "event-e2"]);
  assert.deepEqual(filterMarketListings(listings, f({ cat: "tickets", maxPrice: 100 }), NOW).map((l) => l.id), ["event-e2"]);
  const wk = dateWindow("weekend", NOW)!;
  assert.equal(new Date(wk.start + 2 * 3600000).toISOString().slice(0, 10), "2026-12-25");

  // food: add-ons
  assert.deepEqual(filterMarketListings(listings, f({ cat: "food", addons: true }), NOW).map((l) => l.id), ["shop-s1"]);

  // catering: guest capacity and urgent backup
  assert.deepEqual(filterMarketListings(listings, f({ cat: "catering", guests: 300 }), NOW).map((l) => l.id), ["shop-s2"]);
  assert.deepEqual(filterMarketListings(listings, f({ cat: "catering", guests: 50 }), NOW).map((l) => l.id), ["shop-s2", "shop-s3"]);
  assert.deepEqual(filterMarketListings(listings, f({ cat: "catering", urgent: true }), NOW).map((l) => l.id), ["shop-s2"]);

  // beauty: house-call, budget, rated
  assert.deepEqual(filterMarketListings(listings, f({ cat: "beauty", houseCall: true }), NOW).map((l) => l.id), ["shop-s4"]);
  assert.deepEqual(filterMarketListings(listings, f({ cat: "beauty", budget: true }), NOW).map((l) => l.id), ["shop-s4"]);
  assert.deepEqual(filterMarketListings(listings, f({ cat: "beauty", rated: true }), NOW).map((l) => l.id), ["shop-s4"]);

  // fashion: condition
  assert.deepEqual(filterMarketListings(listings, f({ cat: "fashion", condition: "preloved" }), NOW).map((l) => l.id), ["shop-s5"]);
  assert.deepEqual(filterMarketListings(listings, f({ cat: "fashion", condition: "new" }), NOW).map((l) => l.id), []);

  // smart filters from another category are ignored
  assert.equal(filterMarketListings(listings, f({ cat: "food", urgent: true, guests: 300 }), NOW).length, 1);
});

test("URL query sync round-trips ?cat, ?sub, ?q and ?city", () => {
  const parsed = parseMarketParams(new URLSearchParams("cat=catering&sub=urgent-backup&q=braai&city=Pretoria&guests=150&urgent=1"));
  assert.equal(parsed.cat, "catering");
  assert.equal(parsed.sub, "urgent-backup");
  assert.equal(parsed.q, "braai");
  assert.equal(parsed.city, "Pretoria");
  assert.equal(parsed.guests, 150);
  assert.equal(parsed.urgent, true);
  assert.equal(marketParamsToQuery(parsed), "?cat=catering&sub=urgent-backup&q=braai&city=Pretoria&guests=150&urgent=1");
  assert.equal(marketHref({ cat: "tickets", when: "weekend", maxPrice: 200 }), "/market?cat=tickets&when=weekend&max=200");
  assert.equal(marketParamsToQuery(EMPTY_MARKET_FILTERS), "");

  // invalid values are dropped; a subcategory from another category is ignored
  const bad = parseMarketParams({ cat: "nonsense", sub: "barbers", guests: "42" });
  assert.equal(bad.cat, "");
  assert.equal(bad.sub, "");
  assert.equal(bad.guests, null);
  assert.equal(parseMarketParams({ cat: "food", sub: "barbers" }).sub, "");
  // filters that do not belong to the category are not written to the URL
  assert.equal(marketParamsToQuery(f({ cat: "food", urgent: true })), "?cat=food");
});

test("shop manager stores and reads Market categories in the item category text", () => {
  assert.equal(formatItemMarketCategory("beauty", "barbers"), "Beauty & Grooming · Barbers");
  assert.equal(formatItemMarketCategory("food", ""), "Food & Drinks");
  assert.deepEqual(parseItemMarketCategory("Beauty & Grooming · Barbers"), { cat: "beauty", sub: "barbers" });
  assert.deepEqual(parseItemMarketCategory("Food & Drinks"), { cat: "food", sub: "" });
  assert.equal(parseItemMarketCategory("Platters"), null);
  assert.equal(defaultMarketCategoryForShopType("CATERING"), "catering");
  assert.equal(defaultMarketCategoryForShopType("PRODUCTS"), "goods");
  assert.equal(defaultMarketCategoryForShopType("SERVICES"), "services");
});

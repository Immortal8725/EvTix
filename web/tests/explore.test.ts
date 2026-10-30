import { test } from "node:test";
import assert from "node:assert/strict";
import { activeCount, apiQuery, EMPTY, filtersToQuery, parseFilters, PRICE_MAX, priceLabel, resultLabel, setPrice, setWhen, toggle } from "../src/lib/explore";

const p = (s: string) => new URLSearchParams(s);

test("filters round-trip through the shareable URL", () => {
  const f = { ...EMPTY, when: "weekend" as const, free: true, students: true, campus: "TUT", near: true, radius: 25, cat: "music", city: "Pretoria" };
  const q = filtersToQuery(f);
  assert.equal(q, "when=weekend&free=1&students=1&campus=TUT&near=1&km=25&cat=music&city=Pretoria");
  assert.deepEqual(parseFilters(p(q)), f);
  assert.equal(filtersToQuery(EMPTY), "");
});

test("custom dates and broken values fall back safely", () => {
  const f = parseFilters(p("from=2026-11-06&to=2026-11-07"));
  assert.equal(f.when, "dates");
  assert.equal(filtersToQuery(f), "from=2026-11-06&to=2026-11-07");
  const bad = parseFilters(p("when=never&from=6 Nov&km=7&min=abc&max=-5"));
  assert.equal(bad.when, "");
  assert.equal(bad.from, "");
  assert.equal(bad.radius, 10);
  assert.equal(bad.min, null);
  assert.equal(bad.max, null);
});

test("price range: swapped bounds, top of slider means 'and up', and Free clears it", () => {
  assert.deepEqual([parseFilters(p("min=300&max=100")).min, parseFilters(p("min=300&max=100")).max], [100, 300]);
  const f = setPrice(EMPTY, 100, PRICE_MAX);
  assert.equal(f.max, null);
  assert.equal(priceLabel(f), "R100+");
  assert.equal(priceLabel(setPrice(EMPTY, 0, 200)), "R0 – R200");
  assert.equal(priceLabel(EMPTY), "Any price");
  const free = toggle(setPrice(EMPTY, 50, 200), "free");
  assert.equal(free.free, true);
  assert.equal(free.min, null);
  assert.equal(setPrice(free, 50, 100).free, false);
});

test("when chips toggle and clear dates", () => {
  const t = setWhen(EMPTY, "tonight");
  assert.equal(t.when, "tonight");
  assert.equal(setWhen(t, "tonight").when, "");
  const d = { ...setWhen(EMPTY, "dates"), from: "2026-11-06" };
  assert.equal(setWhen(d, "weekend").from, "");
});

test("API query: server-side names, live location first, then city, never coordinates in the page URL", () => {
  const f = { ...EMPTY, near: true, radius: 5, free: true, min: null };
  const live = apiQuery(f, { here: { lat: -25.75, lng: 28.23 } });
  assert.match(live.query, /lat=-25\.7500&lng=28\.2300&radiusKm=5/);
  assert.match(live.query, /free=true/);
  assert.equal(live.centre, "you");
  const saved = apiQuery(f, { savedCity: "Durban" });
  assert.match(saved.query, /lat=-29\.8587/);
  assert.equal(saved.centre, "Durban");
  const none = apiQuery(f, {});
  assert.doesNotMatch(none.query, /radiusKm/);
  assert.doesNotMatch(filtersToQuery(f), /lat|lng/);
  assert.match(apiQuery({ ...EMPTY, min: 100, max: 400, cat: "music" }, { page: 2 }).query, /minPrice=100&maxPrice=400&category=music&page=2&size=24/);
});

test("active count and result count", () => {
  assert.equal(activeCount(EMPTY), 0);
  assert.equal(activeCount({ ...EMPTY, when: "tonight", free: true, min: 50, max: 100, city: "Durban" }), 4);
  assert.equal(resultLabel(0), "No events");
  assert.equal(resultLabel(1), "1 event");
  assert.equal(resultLabel(1200), "1\u00a0200 events".replace("\u00a0", (1200).toLocaleString("en-ZA").slice(1, 2)));
});

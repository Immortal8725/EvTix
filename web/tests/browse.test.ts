import { test } from "node:test";
import assert from "node:assert/strict";
import { browse, filtersOn, PLACES } from "../src/lib/browse";

const ev = [
  { title: "Amapiano After Dark", city: "Johannesburg", country: "ZA", category: "nightlife" },
  { title: "TUT Freshers", city: "Pretoria", country: "ZA", category: "music", campus: "TUT" },
  { title: "Gospel Sunday", city: "Durban", country: "ZA", category: "religious" },
  { title: "Lagos Live", city: "Lagos", country: "NG", category: "music" },
];

test("public browse is South Africa only, and no country chips are shown", () => {
  assert.equal(browse(ev, "all", "all", "").length, 3);
  assert.ok(!PLACES.some((p) => /nigeria|kenya|lagos|nairobi/i.test(p.label)));
  assert.equal(browse(ev, "all", "all", "lagos").length, 0);
});

test("city, campus and category filters", () => {
  assert.deepEqual(browse(ev, "Pretoria", "all", "").map((e) => e.title), ["TUT Freshers"]);
  assert.deepEqual(browse(ev, "campus", "all", "").map((e) => e.title), ["TUT Freshers"]);
  assert.deepEqual(browse(ev, "all", "religious", "").map((e) => e.title), ["Gospel Sunday"]);
  assert.equal(browse(ev, "Cape Town", "nightlife", "").length, 0);
});

test("search matches title, city and campus", () => {
  assert.equal(browse(ev, "all", "all", "tut").length, 1);
  assert.equal(browse(ev, "all", "all", "durban").length, 1);
});

test("clear filters shows only when something is set", () => {
  assert.equal(filtersOn("all", "all", " "), false);
  assert.equal(filtersOn("Durban", "all", ""), true);
});

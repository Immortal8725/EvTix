import assert from "node:assert/strict";
import test from "node:test";
import { filterPostsByLocation } from "../src/lib/explore-interest.js";

test("filterPostsByLocation uses the same city radius rules as Explore and Home events", () => {
  const posts = [
    { id: "p-jhb", city: "Johannesburg" },
    { id: "p-sandton", city: "Sandton" },
    { id: "p-pta", city: "Pretoria" },
    { id: "p-cpt", city: "Cape Town" },
    { id: "p-none", city: "" },
  ];

  // 40 km around Johannesburg: Joburg + Sandton only (Pretoria stays separate, unlocated excluded)
  assert.deepEqual(
    filterPostsByLocation(posts, { mode: "city", city: "Johannesburg", radiusKm: 40 }).map((p) => p.id),
    ["p-jhb", "p-sandton"],
  );

  // Widened to 100 km: Pretoria joins Local
  assert.deepEqual(
    filterPostsByLocation(posts, { mode: "city", city: "Johannesburg", radiusKm: 100 }).map((p) => p.id),
    ["p-jhb", "p-sandton", "p-pta"],
  );

  // All SA: everything kept
  assert.deepEqual(
    filterPostsByLocation(posts, { mode: "all" }).map((p) => p.id),
    ["p-jhb", "p-sandton", "p-pta", "p-cpt", "p-none"],
  );
});

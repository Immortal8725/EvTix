import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { flipOffset, flipPoint } from "../src/lib/explore-flip";

test("scrolling between renders is not treated as a card move", () => {
  // Card sits 1200px down the document. Before scrolling its viewport top is 1200; after scrolling 905px it is 295.
  const before = flipPoint({ left: 4, top: 1200 }, 0, 0);
  const after = flipPoint({ left: 4, top: 295 }, 0, 905);
  assert.equal(flipOffset(before, after), null);
});

test("a card that really changes place still glides from its old spot", () => {
  const before = flipPoint({ left: 260, top: 400 }, 0, 300);
  const after = flipPoint({ left: 4, top: 130 }, 0, 300);
  assert.deepEqual(flipOffset(before, after), { dx: 256, dy: 270 });
});

test("new cards and sub-pixel differences do not animate", () => {
  assert.equal(flipOffset(undefined, { left: 0, top: 0 }), null);
  assert.equal(flipOffset({ left: 10, top: 10 }, { left: 10.4, top: 9.6 }), null);
});

test("Explore stores FLIP positions in document coordinates and phones do not bob every tile", () => {
  const grid = readFileSync(join(__dirname, "..", "..", "src/components/explore-grid.tsx"), "utf8");
  assert.match(grid, /flipPoint\(li\.getBoundingClientRect\(\), scrollX, scrollY\)/);
  const css = readFileSync(join(__dirname, "..", "..", "src/app/globals.css"), "utf8");
  assert.match(css, /@media \(hover: none\) and \(pointer: coarse\), \(max-width: 767px\) \{\s*\.explore-float-tile \{\s*animation: none;/);
  assert.doesNotMatch(css, /\[data-chrome\] \{\s*transform: translateY\(0\);\s*transition:[^}]*will-change/);
});

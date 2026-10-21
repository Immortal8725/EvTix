import { test } from "node:test";
import assert from "node:assert/strict";
import { heldMinutesLeft, markupProblem, resaleCap, resaleCapText } from "../src/lib/resale";

test("face value by default, never above 10%", () => {
  assert.equal(resaleCap(150), 150);
  assert.equal(resaleCap(150, 5), 157.5);
  assert.equal(resaleCap(150, 50), 165);
  assert.match(resaleCapText(100), /Face value/);
});

test("markup input is checked", () => {
  assert.equal(markupProblem("5"), null);
  assert.ok(markupProblem("11"));
  assert.ok(markupProblem(""));
  assert.ok(markupProblem("-1"));
});

test("waiting-list hold countdown", () => {
  const now = Date.parse("2026-10-21T10:00:00Z");
  assert.equal(heldMinutesLeft("2026-10-21T10:14:10Z", now), 15);
  assert.equal(heldMinutesLeft("2026-10-21T09:59:00Z", now), 0);
  assert.equal(heldMinutesLeft(null, now), 0);
});

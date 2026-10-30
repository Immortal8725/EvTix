import { test } from "node:test";
import assert from "node:assert/strict";
import { ago, gateSeries, moneyLines, pollMs } from "../src/lib/insights";

test("gate series fills missing slots", () => {
  const s = gateSeries([
    { gate: "North", at: "18:00", admitted: 4, duplicates: 0, rejected: 0 },
    { gate: "South", at: "18:05", admitted: 9, duplicates: 1, rejected: 0 },
  ]);
  assert.deepEqual(s.slots, ["18:00", "18:05"]);
  assert.deepEqual(s.gates[0].values, [4, 0]);
  assert.equal(s.max, 9);
});

test("ago and polling", () => {
  const now = Date.parse("2026-10-30T10:00:00Z");
  assert.equal(ago("2026-10-30T09:59:48Z", now), "12 s ago");
  assert.equal(ago("2026-10-30T09:56:00Z", now), "4 min ago");
  assert.equal(ago(null, now), "never");
  assert.equal(pollMs(5, false), 10_000);
  assert.equal(pollMs(0, false), 30_000);
  assert.equal(pollMs(5, true), 60_000);
});

test("money lines", () => {
  const m = moneyLines({ gross: 1000, refunds: 100, net: 900, fees: 50 });
  assert.equal(m[1].value, -100);
  assert.equal(m[2].value, 900);
});

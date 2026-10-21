import { test } from "node:test";
import assert from "node:assert/strict";
import { formatWait, waitText } from "../src/lib/waiting-room";
import { gauges, level } from "../src/lib/ops";
import { friendlyError } from "../src/lib/api";

test("waiting room wording", () => {
  assert.equal(formatWait(30), "under a minute");
  assert.equal(formatWait(600), "about 10 minutes");
  assert.equal(formatWait(5400), "about 1 hour 30 min");
  assert.match(waitText(0, 0, false), /You're next/);
  assert.match(waitText(12500, 2500, true), /12\s500 people ahead.*about 42 minutes.*random/);
});

test("ops gauges warn at 70% of the limit", () => {
  assert.equal(level(100, 2000), "ok");
  assert.equal(level(1400, 2000), "warn");
  assert.equal(level(2000, 2000), "critical");
  const g = gauges({ p95Ms: 1500, errorRate: 0, poolActive: 12, poolMax: 12, queueWaiting: 10, dbMs: 20 },
    { p95Ms: 2000, errorRate: 0.05, poolShare: 0.9, queueWaiting: 100000, dbMs: 1500, warnAt: 0.7 });
  assert.equal(g.find((x) => x.label === "Checkout p95")?.level, "warn");
  assert.equal(g.find((x) => x.label === "Database pool")?.level, "critical");
});

test("errors are friendly, read-only keeps its message", () => {
  assert.match(friendlyError(503, { readOnly: true, error: "Azantix is very busy right now, so buying is paused" }), /paused/);
  assert.match(friendlyError(500, {}), /very busy/);
  assert.match(friendlyError(429, {}), /Too many tries/);
  assert.equal(friendlyError(400, { error: "Pick a seat" }), "Pick a seat");
});

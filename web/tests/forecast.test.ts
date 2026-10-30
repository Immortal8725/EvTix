import { test } from "node:test";
import assert from "node:assert/strict";
import { dayRange, type Forecast } from "../src/lib/forecast";

const base: Forecast = { enoughData: true, ratePerDay: 10, rateLow: 6, rateHigh: 14, daysToSellOut: 5, daysLow: 3.4, daysHigh: 7.6, projectedSoldPct: 100, sellsOutBeforeEvent: true, summary: "" };

test("forecast day range", () => {
  assert.equal(dayRange(base), "3–8 days");
  assert.equal(dayRange({ ...base, daysLow: 1, daysHigh: 1 }), "About 1 day");
  assert.equal(dayRange({ ...base, enoughData: false }), "Not enough sales yet");
  assert.equal(dayRange({ ...base, daysToSellOut: null }), "Not on track to sell out");
});

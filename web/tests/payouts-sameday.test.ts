import { test } from "node:test";
import assert from "node:assert/strict";
import { available, fee, preview } from "../src/lib/payouts-sameday";

test("same-day: reserve is kept back", () => {
  assert.equal(available(1000, 10), 900);
  assert.equal(available(99.99, 10), 89.99);
  assert.equal(available(-1, 10), 0);
});

test("same-day: instant fee is 1.5% with a R5 floor, daily is free", () => {
  assert.equal(fee("instant", 1000), 15);
  assert.equal(fee("instant", 100), 5);
  assert.equal(fee("daily", 1000), 0);
});

test("same-day: preview refuses what the server would refuse", () => {
  assert.equal(preview("daily", 100, 900, false).ok, false);
  assert.equal(preview("daily", 49, 900, true).ok, false);
  assert.equal(preview("daily", 901, 900, true).ok, false);
  assert.deepEqual(preview("instant", 1000, 1000, true).net, 985);
});

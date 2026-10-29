import { test } from "node:test";
import assert from "node:assert/strict";
import { allInLabel, allInPrice, feeFor } from "../src/lib/all-in";
import { headline, levelFrom, overall } from "../src/lib/status";

const zar = (n: number) => `R${n.toFixed(2)}`;

test("all-in price adds 3% plus R3.50 per ticket", () => {
  assert.equal(feeFor(100), 6.5);
  assert.equal(allInPrice(100), 106.5);
  assert.equal(feeFor(100, 2), 13);
});

test("free and absorbed tickets have no fee", () => {
  assert.equal(feeFor(0), 0);
  assert.equal(allInPrice(150, true), 150);
  assert.equal(allInLabel(0, false, zar), null);
  assert.equal(allInLabel(150, true, zar), "All-in price, no booking fee");
  assert.equal(allInLabel(100, false, zar), "R106.50 all-in (incl. R6.50 fee)");
});

test("status rolls up to the worst check", () => {
  assert.equal(levelFrom(true, 200), "up");
  assert.equal(levelFrom(true, 3000), "degraded");
  assert.equal(levelFrom(false, 10), "down");
  assert.equal(overall([{ name: "a", level: "up" }, { name: "b", level: "degraded" }]), "degraded");
  assert.equal(headline(overall([{ name: "a", level: "down" }])), "Some systems are down");
});

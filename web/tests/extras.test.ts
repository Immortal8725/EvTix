import { test } from "node:test";
import assert from "node:assert/strict";
import { premium, priceNote, randFromCents } from "../src/lib/extras";

test("cashless and pricing labels", () => {
  assert.equal(randFromCents(12550), "R125.50");
  assert.equal(priceNote(100, 100, true), "");
  assert.match(priceNote(100, 110, true), /up with demand.*R100.*Locked/);
  assert.equal(priceNote(100, 90, false), "");
});

test("insurance premium mirrors the server", () => {
  assert.equal(premium(50), 10);
  assert.equal(premium(450), 32);
});

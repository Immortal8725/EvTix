import { test } from "node:test";
import assert from "node:assert/strict";
import { cashlessOutstanding, premium, priceNote, pricingProblem, randFromCents } from "../src/lib/extras";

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

test("organiser pricing limits and cashless outstanding", () => {
  assert.equal(pricingProblem(100, 80, 130), null);
  assert.match(pricingProblem(100, 120, 130)!, /lowest/);
  assert.match(pricingProblem(100, 80, 90)!, /highest/);
  assert.equal(cashlessOutstanding({ topupCents: 10000, chargeCents: 2500, refundCents: 500 }), 7000);
});

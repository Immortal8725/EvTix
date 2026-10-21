import { test } from "node:test";
import assert from "node:assert/strict";
import { isOnSale, percentOff, previewPrice, saleEndsLabel, salePayload, saleProblems } from "../src/lib/sale";
import { fromApi } from "../src/lib/tickets";

const now = new Date("2026-10-21T10:00:00Z");
const form = { discountType: "fixed" as const, value: "70", startsAt: "", endsAt: "2026-10-24T18:00", cap: "" };

test("was/now only shows for a real sale", () => {
  assert.equal(isOnSale({ price: 280, wasPrice: 350, onSale: true }), true);
  assert.equal(percentOff({ price: 280, wasPrice: 350, onSale: true }), 20);
  assert.equal(isOnSale({ price: 350, onSale: false }), false);
  assert.equal(isOnSale({ price: 350, wasPrice: 350, onSale: true }), false);
});

test("sale end reads in South African time", () => {
  assert.equal(saleEndsLabel("2026-10-23T16:00:00Z", now), "Sale ends Fri 23 Oct 18:00");
  assert.equal(saleEndsLabel("2026-10-21T16:00:00Z", now), "Sale ends today 18:00");
  assert.equal(saleEndsLabel(undefined, now), "");
});

test("preview price for % and R off", () => {
  assert.equal(previewPrice(250, { discountType: "percent", value: "20" }), 200);
  assert.equal(previewPrice(250, { discountType: "fixed", value: "70" }), 180);
  assert.equal(previewPrice(250, { discountType: "fixed", value: "" }), null);
});

test("form checks", () => {
  assert.deepEqual(saleProblems(250, form, now), []);
  assert.match(saleProblems(250, { ...form, discountType: "percent", value: "95" }, now)[0], /90%/);
  assert.match(saleProblems(250, { ...form, value: "250" }, now)[0], /less than/);
  assert.match(saleProblems(250, { ...form, endsAt: "2026-10-20T10:00" }, now)[0], /passed/);
  assert.match(saleProblems(250, { ...form, cap: "0" }, now)[0], /limit/);
});

test("payload leaves out blank start and limit", () => {
  const p = salePayload(form);
  assert.equal(p.discountType, "fixed");
  assert.equal(p.value, 70);
  assert.ok(!("startsAt" in p) && !("cap" in p));
  assert.equal(salePayload({ ...form, cap: "50" }).cap, 50);
});

test("the edit form keeps the normal price while a sale runs", () => {
  assert.equal(fromApi({ id: "a", name: "GA", price: 280, basePrice: 350 }).price, "350");
});

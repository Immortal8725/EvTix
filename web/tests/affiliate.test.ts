import { test } from "node:test";
import assert from "node:assert/strict";
import { affiliateLink, conversion, bankLabel, payoutBlocker, rand } from "../src/lib/affiliate";

test("links carry the code, on the home page or an event", () => {
  assert.equal(affiliateLink("https://azantix.co.za/", "SIPHO3333"), "https://azantix.co.za/?ref=SIPHO3333");
  assert.equal(affiliateLink("https://azantix.co.za", "SIPHO3333", "amapiano-after-dark"), "https://azantix.co.za/events/amapiano-after-dark?ref=SIPHO3333");
});

test("conversion and money", () => {
  assert.equal(conversion(0, 0), "–");
  assert.equal(conversion(3, 40), "7.5%");
  assert.match(rand(1250.5), /^R1\s250[.,]50$/);
  assert.ok(rand(-84).startsWith("−R84"));
});

test("payout button explains what is missing", () => {
  const base = { available: 250, minPayout: 100, status: "active", inPayout: 0, bank: { status: "verified" } };
  assert.equal(payoutBlocker(base), null);
  assert.match(payoutBlocker({ ...base, status: "paused" })!, /paused/);
  assert.match(payoutBlocker({ ...base, inPayout: 50 })!, /on its way/);
  assert.match(payoutBlocker({ ...base, bank: { status: "missing" } })!, /bank account first/);
  assert.match(payoutBlocker({ ...base, bank: { status: "pending_check" } })!, /checking/);
  assert.match(payoutBlocker({ ...base, available: 99 })!, /R100/);
});

test("bank names show the way the bank writes them", () => {
  assert.equal(bankLabel("capitec"), "Capitec");
  assert.equal(bankLabel("fnb"), "FNB");
  assert.equal(bankLabel(undefined), "");
});

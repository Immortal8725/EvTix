import { test } from "node:test";
import assert from "node:assert/strict";
import { isJunk, publicEvents, ticketBar } from "../src/lib/listing";
import { guestAllowed } from "../src/lib/guest";
import { refundSummary } from "../src/lib/refunds";
import { stepProblems } from "../src/lib/create-steps";

const now = new Date("2026-10-23T10:00:00Z");
const base = { slug: "x", title: "Soweto Jazz Night", venueName: "Soweto Theatre", city: "Johannesburg", country: "ZA", status: "published", startDateTime: "2026-11-01T18:00:00Z", endDateTime: "2026-11-01T23:00:00Z" };

test("test and junk events are hidden from public lists", () => {
  assert.equal(isJunk({ title: "Test event", venueName: "Somewhere" } as never), true);
  assert.equal(isJunk({ title: "ab", venueName: "Somewhere" } as never), true);
  assert.equal(isJunk({ title: "Soweto Jazz Night", venueName: "Soweto Theatre" } as never), false);
  const list = publicEvents([base, { ...base, slug: "t", title: "Testing 123" }, { ...base, slug: "p", startDateTime: "2026-10-01T18:00:00Z", endDateTime: "2026-10-01T23:00:00Z" }] as never[], now);
  assert.deepEqual(list.map((e: { slug: string }) => e.slug), ["x"]);
});

test("ticket bar respects cancelled, past and sold-out events", () => {
  assert.equal(ticketBar({ ...base, status: "cancelled" } as never, "R100", now).disabled, true);
  assert.equal(ticketBar({ ...base, startDateTime: "2026-10-01T18:00:00Z", endDateTime: "2026-10-01T23:00:00Z" } as never, "R100", now).cta, "Event ended");
  assert.equal(ticketBar({ ...base, soldOut: true } as never, "R100", now).cta, "Join waiting list");
  const ok = ticketBar(base as never, "R100", now);
  assert.equal(ok.cta, "Get tickets");
  assert.equal(ok.label, "From R100");
});

test("guest checkout is off for waiting room, big on-sales and student events", () => {
  assert.equal(guestAllowed({}), true);
  assert.equal(guestAllowed({ queueEnabled: true }), false);
  assert.equal(guestAllowed({ bigOnsale: true }), false);
  assert.equal(guestAllowed({ studentGated: true }), false);
});

test("refund summary uses plain words and blocks after doors", () => {
  const f = (n: number) => `R${n}`;
  assert.match(refundSummary({ band: "full_cash", cash: 200, credit: 0 }, f).text, /R200 back to you in full/);
  assert.match(refundSummary({ band: "half_credit", cash: 100, credit: 100 }, f).text, /credit/);
  assert.equal(refundSummary({ band: "too_late", cash: 0, credit: 0 }, f).allowed, false);
});

test("create-event steps check basics and dates", () => {
  const d = { title: "", description: "", venueName: "", city: "", startDateTime: "", endDateTime: "" };
  assert.ok(stepProblems(0, d, now.getTime()).length >= 2);
  const good = { title: "Soweto Jazz", description: "A night of live jazz", venueName: "Soweto Theatre", city: "Johannesburg", startDateTime: "2026-11-01T18:00", endDateTime: "2026-11-01T23:00" };
  assert.deepEqual(stepProblems(0, good, now.getTime()), []);
  assert.deepEqual(stepProblems(1, good, now.getTime()), []);
  assert.ok(stepProblems(1, { ...good, endDateTime: "2026-11-01T17:00" }, now.getTime()).some((p) => p.includes("after")));
});

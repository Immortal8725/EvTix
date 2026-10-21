import { test } from "node:test";
import assert from "node:assert/strict";
import { daysLeft, postponeProblems, statementCsv } from "../src/lib/refunds";

test("days left on a postponement refund offer", () => {
  const now = Date.UTC(2026, 9, 21, 12);
  assert.equal(daysLeft("2026-11-04T12:00:00Z", now), 14);
  assert.equal(daysLeft("2026-10-20T12:00:00Z", now), 0);
  assert.equal(daysLeft(null, now), 0);
});

test("postpone form needs a future date and a reason", () => {
  const now = Date.UTC(2026, 9, 21, 12);
  assert.deepEqual(postponeProblems("2026-12-01T18:00", "Venue flooded", now), []);
  assert.match(postponeProblems("2026-10-01T18:00", "x", now)[0], /future/);
  assert.equal(postponeProblems("", "", now).length, 2);
});

test("statement CSV is quoted and blocks spreadsheet formulas", () => {
  const csv = statementCsv([{ eventId: "e", title: "=cmd()", status: "published", ticketsSold: 3, gross: 900, fees: 30, refunds: 0, net: 900, paid: 0, upcoming: 720, reserve: 180, held: 0 }]);
  assert.match(csv, /^event,start/);
  assert.match(csv, /"'=cmd\(\)"/);
  assert.match(csv, /"720"/);
});

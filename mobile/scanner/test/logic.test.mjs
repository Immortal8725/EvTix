import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// src/logic.js is plain ESM with no imports; load it the same way Metro would see it.
const src = readFileSync(new URL("../src/logic.js", import.meta.url), "utf8");
const L = await import("data:text/javascript," + encodeURIComponent(src));

test("door till is for supervisors and staff, not scanners", () => {
  assert.equal(L.canUseTill("supervisor"), true);
  assert.equal(L.canUseTill("SUPERVISOR"), true);
  assert.equal(L.canUseTill("staff"), false);
  assert.equal(L.canUseTill("scanner"), false);
  assert.equal(L.canUseTill(undefined), false);
});

test("event picker: upcoming first, search by title, venue or city, drops old events", () => {
  const now = new Date("2026-10-24T18:00:00+02:00");
  const events = [
    { id: "a", title: "Jazz on the Lawn", venueName: "Zoo Lake", city: "Johannesburg", startDateTime: "2026-11-07T15:00:00+02:00" },
    { id: "b", title: "Amapiano After Dark", venueName: "Kitcheners", city: "Johannesburg", startDateTime: "2026-10-24T21:00:00+02:00" },
    { id: "c", title: "Last week's show", startDateTime: "2026-10-17T21:00:00+02:00" },
    { id: "d", title: "Started an hour ago", startDateTime: "2026-10-24T17:00:00+02:00" },
    { title: "no id" },
  ];
  assert.deepEqual(L.pickableEvents(events, "", now).map((e) => e.id), ["d", "b", "a"]);
  assert.deepEqual(L.pickableEvents(events, "zoo", now).map((e) => e.id), ["a"]);
  assert.deepEqual(L.pickableEvents(events, "  AMAPIANO ", now).map((e) => e.id), ["b"]);
});

test("till checks and totals", () => {
  assert.equal(L.tillProblem({ ticketTypeId: "", quantity: 1, tender: "cash", buyerName: "Thabo" }), "Choose a ticket type");
  assert.match(L.tillProblem({ ticketTypeId: "t", quantity: 11, tender: "cash", buyerName: "Thabo" }), /1 to 10/);
  assert.match(L.tillProblem({ ticketTypeId: "t", quantity: 2, tender: "eft", buyerName: "Thabo" }), /cash or card/);
  assert.match(L.tillProblem({ ticketTypeId: "t", quantity: 2, tender: "cash", buyerName: " " }), /guest name/);
  assert.equal(L.tillProblem({ ticketTypeId: "t", quantity: 2, tender: "card", buyerName: "Thabo" }), null);
  assert.equal(L.tillTotal("150.00", 3), 450);
  assert.equal(L.tillTotal(99.99, 2), 199.98);
  assert.equal(L.rand(1250), "R1 250");
  assert.equal(L.rand(199.98), "R199.98");
});

test("scan helpers", () => {
  assert.equal(L.ticketIdFromQr("v1.abc-123|seed.sig"), "abc-123");
  assert.equal(L.ticketIdFromQr("garbage"), "");
  assert.equal(L.tone("green"), "ok");
  assert.equal(L.tone("yellow"), "warn");
  assert.equal(L.tone("red"), "bad");
  assert.equal(L.tone(undefined), "info");
});

test("mesh hub is optional; modes cycle dark, light, sunlight", () => {
  assert.equal(L.meshConfigured(""), false);
  assert.equal(L.meshConfigured(undefined), false);
  assert.equal(L.meshConfigured("http://192.168.1.20:18083"), true);
  assert.equal(L.nextMode("dark"), "light");
  assert.equal(L.nextMode("light"), "sunlight");
  assert.equal(L.nextMode("sunlight"), "dark");
});

test("offline check admits once, then warns; server re-entries read clearly", () => {
  const ev = "e1";
  const cache = [{ ticketId: "t1", eventId: ev, qrSeed: "s1", firstName: "Lerato", scanCount: 0, status: "valid" },
    { ticketId: "t2", eventId: ev, qrSeed: "s2", scanCount: 1, status: "used" }];
  const admitted = new Set();
  const a = L.offlineCheck(cache, `VULA2.t1|${ev}|s1|x.sig`, admitted);
  assert.equal(a.ok, true);
  admitted.add("t1");
  assert.equal(L.offlineCheck(cache, `VULA2.t1|${ev}|s1|x.sig`, admitted).tone, "warn");
  assert.equal(L.offlineCheck(cache, `VULA2.t2|${ev}|s2|x.sig`, new Set()).tone, "warn");
  assert.equal(L.offlineCheck(cache, `VULA2.t1|${ev}|WRONG|x.sig`, new Set()).message, "Invalid code");
  assert.equal(L.offlineCheck(cache, `VULA2.t1|other|s1|x.sig`, new Set()).message, "Wrong event");
  assert.equal(L.offlineCheck(cache, "VULA2.zz|e1|s|x.sig", new Set()).ok, false);
  assert.deepEqual([...L.admittedFromCache(cache)], ["t2"]);
  const line = L.reentryLine({ firstName: "Lerato", bookingReference: "VLA1", firstGate: "North", laterGate: "South", firstAt: "x", laterAt: "y" }, (v) => v);
  assert.equal(line, "Lerato (VLA1): in at gate North at x, again at gate South at y");
});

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

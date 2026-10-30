import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// src/logic.js is plain ESM with no imports; load it the same way Metro would see it.
const src = readFileSync(new URL("../src/logic.js", import.meta.url), "utf8");
const L = await import("data:text/javascript," + encodeURIComponent(src));

test("door till is for supervisors and staff, not scanners", () => {
  assert.equal(L.canUseTill("box_office"), true);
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
  const KEY = "event-key";
  const cache = [{ ticketId: "t1", eventId: ev, qrSeed: "s1", firstName: "Lerato", scanCount: 0, status: "valid" },
    { ticketId: "t2", eventId: ev, qrSeed: "s2", scanCount: 1, status: "used" }];
  const v2 = (t, e, seed) => `VULA2.${t}|${e}|${seed}|3.${L.hmacHex(KEY, `${t}|${e}|${seed}|3`)}`;
  const admitted = new Set();
  const now = Date.now();
  const a = L.offlineCheck(cache, v2("t1", ev, "s1"), admitted, now, KEY);
  assert.equal(a.ok, true);
  admitted.add("t1");
  assert.equal(L.offlineCheck(cache, v2("t1", ev, "s1"), admitted, now, KEY).tone, "warn");
  assert.equal(L.offlineCheck(cache, v2("t2", ev, "s2"), new Set(), now, KEY).tone, "warn");
  assert.equal(L.offlineCheck(cache, v2("t1", ev, "WRONG"), new Set(), now, KEY).message, "Invalid code");
  assert.equal(L.offlineCheck(cache, v2("t1", "other", "s1"), new Set(), now, KEY).message, "Wrong event");
  assert.equal(L.offlineCheck(cache, "VULA2.zz|e1|s|3.sig", new Set(), now, KEY).ok, false);
  assert.deepEqual([...L.admittedFromCache(cache)], ["t2"]);
  const line = L.reentryLine({ firstName: "Lerato", bookingReference: "VLA1", firstGate: "North", laterGate: "South", firstAt: "x", laterAt: "y" }, (v) => v);
  assert.equal(line, "Lerato (VLA1): in at gate North at x, again at gate South at y");
});

test("HMAC-SHA256 matches RFC 4231 case 2 and the API's shared VULA3 vector", () => {
  assert.equal(L.hmacHex("Jefe", "what do ya want for nothing?"), "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843");
  const ek = "2caf3e4cabbc72a982eb010ecb5d7c296781ee17e9b3d9116631446737273748";
  const t = "22222222-2222-4222-8222-222222222222";
  const e = "11111111-1111-4111-8111-111111111111";
  const tk = L.ticketKey(ek, t, "seed-abc");
  assert.equal(tk, "a6367d13eb796f096d5042adf5770e514ac161a1933066870a3e986836363026");
  assert.equal(L.rotatingQr(tk, t, e, 58000000), `VULA3.${t}|${e}|58000000.fe7c07324599fb02c17ee6107dec547b`);
});

test("offline gate verifies signatures: forged, edited, stale and transferred codes are refused", () => {
  const KEY = "event-key";
  const t = { ticketId: "t1", eventId: "e1", qrSeed: "s1", scanCount: 0, status: "valid", rotatingQr: true };
  const now = Date.UTC(2026, 9, 24, 18, 0, 0);
  const step = L.qrStep(now);
  const live = L.rotatingQr(L.ticketKey(KEY, "t1", "s1"), "t1", "e1", step);
  assert.equal(L.offlineCheck([t], live, new Set(), now, KEY).ok, true);
  assert.equal(L.offlineCheck([t], live, new Set(), now + 50_000, KEY).ok, true, "a minute of clock drift is fine");
  assert.match(L.offlineCheck([t], live, new Set(), now + 5 * 60_000, KEY).message, /Expired/);
  assert.equal(L.offlineCheck([t], live.slice(0, -2) + "00", new Set(), now, KEY).message, "Invalid code");
  assert.equal(L.offlineCheck([t], live, new Set(), now, "another-events-key").message, "Invalid code");
  assert.equal(L.offlineCheck([{ ...t, qrSeed: "after-transfer" }], live, new Set(), now, KEY).message, "Invalid code");
  const staticCode = `VULA2.t1|e1|s1|3.${L.hmacHex(KEY, "t1|e1|s1|3")}`;
  assert.match(L.offlineCheck([t], staticCode, new Set(), now, KEY).message, /screenshot/);
  assert.equal(L.offlineCheck([{ ...t, rotatingQr: false }], staticCode, new Set(), now, KEY).ok, true, "older tickets still scan");
  assert.equal(L.offlineCheck([t], `VULA2.t1|e1|s1|3.deadbeef`, new Set(), now, KEY).ok, false);
  assert.equal(L.offlineCheck([t], live, new Set(), now, "").ok, false, "no key, no offline admit");
});

test("door codes: typed into XXXX-XXXX, ambiguous characters dropped", () => {
  assert.equal(L.formatDoorCode("k7qm4xtb"), "K7QM-4XTB");
  assert.equal(L.formatDoorCode("k7q"), "K7Q");
  assert.equal(L.formatDoorCode("O0I1K7QM 4XTB99"), "K7QM-4XTB");
  assert.equal(L.doorCodeProblem("K7QM-4XTB"), "");
  assert.match(L.doorCodeProblem("K7Q"), /8 letters/);
});

test("guest search needs a name, last 4 ID digits or a phone number", () => {
  assert.equal(L.guestSearchProblem("Tha"), "");
  assert.match(L.guestSearchProblem("Th"), /3 letters/);
  assert.equal(L.guestSearchProblem("9087"), "");
  assert.equal(L.guestSearchProblem("082 123 4567"), "");
  assert.match(L.guestSearchProblem("123"), /last 4/);
});

test("printed tickets are told apart from the rotating QR", () => {
  assert.equal(L.isPrintedQr("AZP1.abc.n.sig"), true);
  assert.equal(L.isPrintedQr('{"t":"x"}'), false);
});

test("ID barcodes: smart ID PDF417 and green ID book yield only a Luhn-valid ID", () => {
  assert.deepEqual(L.ID_BARCODE_TYPES, ["pdf417", "code39", "code128"]);
  assert.equal(L.idFromBarcode("MOKOENA|THANDI|F|RSA|8001015009087|01 Jan 1980|RSA|Citizen"), "8001015009087");
  assert.equal(L.idFromBarcode("8001015009087"), "8001015009087");
  assert.equal(L.idFromBarcode("8001015009088"), "");
  assert.equal(L.idFromBarcode("80010150090871"), "");
  assert.equal(L.idFromBarcode(""), "");
});

test("event picker keeps an event that is still running or ended under 12 hours ago", () => {
  const now = new Date("2026-10-26T20:00:00+02:00");
  const events = [
    { id: "festival", title: "Two-day fest", startDateTime: "2026-10-25T10:00:00+02:00", endDateTime: "2026-10-27T02:00:00+02:00" },
    { id: "today", title: "Day show", startDateTime: "2026-10-26T06:00:00+02:00", endDateTime: "2026-10-26T14:00:00+02:00" },
    { id: "gone", title: "Last week", startDateTime: "2026-10-18T13:00:00+02:00", endDateTime: "2026-10-18T18:00:00+02:00" },
  ];
  assert.deepEqual(L.pickableEvents(events, "", now).map((e) => e.id), ["festival", "today"]);
});

import { canScan, lastUpdatedLabel, SYNC_MS, cardValue, attendanceItem, enqueueAttendance, isOngoingSeries, pickerWhen, pickableEvents as pick2 } from "../src/logic.js";

test("card values are trimmed and upper-cased", () => {
  assert.equal(cardValue(" 04 a1 b2 c3 "), "04A1B2C3");
  assert.equal(cardValue("12"), null);
});

test("offline register queue drops double taps", () => {
  const a = attendanceItem("card", { card: "ABCD1234" });
  const q = enqueueAttendance(enqueueAttendance([], a), attendanceItem("card", { card: "ABCD1234" }));
  assert.equal(q.length, 1);
  assert.equal(enqueueAttendance(q, attendanceItem("manual", { studentNumber: "2024001" })).length, 2);
});

test("ongoing series stay pickable and show today's session", () => {
  const now = new Date("2026-11-04T08:00:00+02:00");
  const old = { id: "s", title: "Choir", startDateTime: "2026-01-01T18:00:00+02:00", repeatRule: "weekly", repeatUntil: null, todaySession: { startsAt: "2026-11-04T18:00:00+02:00" } };
  assert.ok(isOngoingSeries(old, now));
  assert.equal(pick2([old], "", now).length, 1);
  assert.match(pickerWhen(old, () => "18:00"), /Today's session 18:00/);
  assert.equal(isOngoingSeries({ ...old, repeatUntil: "2026-10-01" }, now), false);
});

test("action button: success shows green let in with name and ticket type", () => {
  assert.deepEqual(L.buttonOutcome({ severity: "green", firstName: "Thabo", ticketType: "VIP" }), { tone: "ok", label: "Let in ✓ Thabo · VIP" });
  assert.deepEqual(L.buttonOutcome({ tone: "ok" }), { tone: "ok", label: "Let in ✓" });
});

test("action button: refusals are red with a short reason", () => {
  assert.deepEqual(L.buttonOutcome({ severity: "red", message: "Ticket already used at 19:02" }), { tone: "bad", label: "✗ Already in" });
  assert.deepEqual(L.buttonOutcome({ severity: "red", message: "Invalid code" }), { tone: "bad", label: "✗ Wrong code" });
  assert.deepEqual(L.buttonOutcome({ severity: "red", message: "Too many tries, locked for 15 minutes" }), { tone: "bad", label: "✗ Locked, try later" });
  assert.equal(L.buttonOutcome(null).tone, "bad");
});

test("action button: offline is amber 'Saved offline, will sync'", () => {
  assert.deepEqual(L.buttonOutcome({ offline: true }), { tone: "warn", label: "Saved offline, will sync" });
});

test("vibration: success one short buzz, failure double", () => {
  assert.deepEqual(L.vibrationPattern("ok"), [0, 60]);
  assert.equal(L.vibrationPattern("bad").length, 4);
  assert.equal(L.OUTCOME_HOLD_MS, 3000);
});

test("unknown ticket offline is amber, never a red refusal", () => {
  const r = L.offlineCheck([], "VULA2.abc|ev|seed|1.sig", new Set(), Date.now(), "");
  assert.equal(r.ok, false);
  assert.equal(r.tone, "warn");
  assert.equal(r.unknown, true);
});

test("camera waits while checking and while a result is held", () => {
  assert.equal(canScan({ busy: false, held: false }), true);
  assert.equal(canScan({ busy: true, held: false }), false);
  assert.equal(canScan({ busy: false, held: true }), false);
  assert.equal(SYNC_MS, 30000);
});

test("last updated label", () => {
  assert.equal(lastUpdatedLabel(0), "Ticket list not downloaded yet");
  const now = Date.now();
  assert.equal(lastUpdatedLabel(now - 5000, now), "Tickets updated just now");
  const at = new Date(2026, 9, 29, 14, 5).getTime();
  assert.equal(lastUpdatedLabel(at, at + 600000), "Tickets updated 14:05");
});

test("the button names the reserved seat", () => {
  const out = L.buttonOutcome({ tone: "ok", firstName: "Thandi", ticketType: "Stalls", seatLabel: "Stalls B7" });
  assert.equal(out.label, "Let in ✓ Thandi · Stalls · Seat Stalls B7");
});

test("the button names a gala table seat without doubling the word seat", () => {
  const out = L.buttonOutcome({ tone: "ok", firstName: "Ayanda", ticketType: "Dinner tables", seatLabel: "Table 7, seat 3" });
  assert.equal(out.label, "Let in ✓ Ayanda · Dinner tables · Table 7, seat 3");
});

test("bar till: amounts, offline limits and references", () => {
  assert.equal(L.toCents("45.50"), 4550);
  assert.equal(L.toCents("45,5"), 4550);
  assert.ok(Number.isNaN(L.toCents("abc")));
  assert.equal(L.offlineChargeProblem("", 100, []), "Tap or scan a wristband first");
  assert.equal(L.offlineChargeProblem("T1", 30000, []), null);
  assert.match(L.offlineChargeProblem("T1", 30100, []), /R300/);
  const q = [{ tag: "T1", cents: 30000 }, { tag: "T1", cents: 30000 }, { tag: "T1", cents: 30000 }, { tag: "T2", cents: 30000 }];
  assert.match(L.offlineChargeProblem("T1", 20000, q), /sync the till/);
  assert.equal(L.offlineChargeProblem("T2", 20000, q), null);
  const a = L.clientRef("dev", 1, 0.1), b = L.clientRef("dev", 1, 0.2);
  assert.notEqual(a, b);
  assert.ok(a.length <= 64);
  assert.equal(L.isNetworkError({ offline: true }), true);
  assert.equal(L.isNetworkError(new Error("Not enough balance")), false);
});

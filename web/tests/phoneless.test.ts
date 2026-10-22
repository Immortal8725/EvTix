import { test } from "node:test";
import assert from "node:assert/strict";
import { bulkPdfPath, guestProblems, idPrivacyLine, luhnOk, pdfPath, reconCsv } from "../src/lib/phoneless";

test("guest form: full name needed, ID optional but checked", () => {
  assert.deepEqual(guestProblems({ fullName: "Thandi Mokoena" }), []);
  assert.deepEqual(guestProblems({ fullName: "Thandi Mokoena", idNumber: "8001015009087" }), []);
  assert.deepEqual(guestProblems({ fullName: "Thandi Mokoena", idNumber: "9087" }), []);
  assert.match(guestProblems({ fullName: "T" })[0], /full name/);
  assert.match(guestProblems({ fullName: "Thandi", idNumber: "8001015009088" })[0], /does not look right/);
  assert.match(guestProblems({ fullName: "Thandi", idNumber: "12" })[0], /last 4/);
  assert.match(guestProblems({ fullName: "Thandi", phone: "082" })[0], /too short/);
});

test("Luhn check matches SA ID numbers", () => {
  assert.equal(luhnOk("8001015009087"), true);
  assert.equal(luhnOk("8001015009088"), false);
});

test("privacy line says only the last 4 digits are kept", () => {
  assert.match(idPrivacyLine("8001015009087"), /last 4 digits \(9087\)/);
  assert.match(idPrivacyLine(""), /name only/);
});

test("PDF paths for a ticket and an organiser bulk print", () => {
  assert.equal(pdfPath("t1"), "/api/v1/tickets/t1/pdf");
  assert.equal(bulkPdfPath("e1"), "/api/v1/organizer/events/e1/tickets.pdf");
});

test("reconciliation CSV is safe for spreadsheets", () => {
  const csv = reconCsv([{ day: "2026-11-01", seller: "=HYPERLINK()", cash: 150, card: 0, cashSales: 1, cardSales: 0, tickets: 1 }]);
  assert.match(csv, /^day,seller,cash/);
  assert.match(csv, /"'=HYPERLINK\(\)"/);
});

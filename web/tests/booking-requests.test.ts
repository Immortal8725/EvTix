import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  bookingStatusLabel,
  bookingStatusPillClass,
  canProviderRespond,
  canRequesterCancel,
  formatBookingDate,
  formatBudgetZar,
  parseRandsToCents,
  PREVIEW_BOOKING_REQUESTS,
} from "../src/lib/booking-requests";

describe("booking-requests helpers", () => {
  it("parses Rand strings to integer cents safely", () => {
    assert.equal(parseRandsToCents("4500"), 450000);
    assert.equal(parseRandsToCents("R 1 500"), 150000);
    assert.equal(parseRandsToCents("R1,250.50"), 125050);
    assert.equal(parseRandsToCents("0"), 0);
    assert.equal(parseRandsToCents("   "), null);
    assert.equal(parseRandsToCents("-50"), null);
    assert.equal(parseRandsToCents("abc"), null);
    assert.equal(parseRandsToCents("10.999"), null);
  });

  it("formats ZAR budgets and ISO dates cleanly", () => {
    assert.equal(formatBudgetZar(450000), "R4 500");
    assert.equal(formatBudgetZar(125050), "R1 250.50");
    assert.equal(formatBudgetZar(null), "");

    const formatted = formatBookingDate("2027-01-16");
    assert.ok(formatted.includes("2027"));
    assert.ok(formatted.includes("16"));
    assert.equal(formatBookingDate(null), "");
  });

  it("uses South African English status labels and tone classes", () => {
    assert.equal(bookingStatusLabel("PENDING"), "Pending");
    assert.equal(bookingStatusLabel("ACCEPTED"), "Accepted");
    assert.equal(bookingStatusLabel("DECLINED"), "Declined");
    assert.equal(bookingStatusLabel("CANCELED"), "Cancelled");
    assert.ok(bookingStatusPillClass("ACCEPTED").includes("#059669"));
  });

  it("enforces provider and requester action permissions", () => {
    assert.equal(canProviderRespond({ direction: "INCOMING", status: "PENDING" }), true);
    assert.equal(canProviderRespond({ direction: "INCOMING", status: "ACCEPTED" }), false);
    assert.equal(canProviderRespond({ direction: "OUTGOING", status: "PENDING" }), false);

    assert.equal(canRequesterCancel({ direction: "OUTGOING", status: "PENDING" }), true);
    assert.equal(canRequesterCancel({ direction: "OUTGOING", status: "DECLINED" }), false);
    assert.equal(canRequesterCancel({ direction: "INCOMING", status: "PENDING" }), false);
  });

  it("ships valid preview sample booking requests", () => {
    assert.ok(PREVIEW_BOOKING_REQUESTS.length >= 2);
    assert.ok(PREVIEW_BOOKING_REQUESTS.some((r) => r.direction === "INCOMING" && r.status === "PENDING"));
    assert.ok(PREVIEW_BOOKING_REQUESTS.some((r) => r.status === "ACCEPTED"));
  });
});

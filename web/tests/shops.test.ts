import test from "node:test";
import assert from "node:assert/strict";
import {
  buildWhatsAppInquiryUrl,
  calculateItemTotalCents,
  formatZar,
  matchesUrgentCatering,
  roleBadgeMeta,
  urgentBadgeText,
} from "../src/lib/shops";

test("matchesUrgentCatering handles 300 guests in 3 hours emergency backup scenario", () => {
  const rapid = {
    maxGuests: 500,
    leadTimeHours: 24,
    urgentAvailable: true,
    urgentMaxGuests: 350,
    urgentLeadTimeHours: 3,
  };
  const slow = {
    maxGuests: 500,
    leadTimeHours: 24,
    urgentAvailable: false,
    urgentMaxGuests: null,
    urgentLeadTimeHours: null,
  };
  const smallUrgent = {
    maxGuests: 150,
    leadTimeHours: 12,
    urgentAvailable: true,
    urgentMaxGuests: 100,
    urgentLeadTimeHours: 2,
  };

  assert.equal(matchesUrgentCatering(rapid, 300, 3, false), true);
  assert.equal(matchesUrgentCatering(rapid, 300, 3, true), true);
  assert.equal(matchesUrgentCatering(slow, 300, 3, false), false);
  assert.equal(matchesUrgentCatering(slow, 300, 24, false), true);
  assert.equal(matchesUrgentCatering(smallUrgent, 300, 3, false), false);
  assert.equal(matchesUrgentCatering(smallUrgent, 80, 3, true), true);
});

test("calculateItemTotalCents sums base price, selected add-ons and quantity", () => {
  const total = calculateItemTotalCents(
    11500,
    [
      { name: "Extra lamb chops", priceCents: 4500 },
      { name: "Cold drink", priceCents: 1800 },
    ],
    2,
  );
  assert.equal(total, 35600);
  assert.equal(formatZar(total), "R356");
  assert.equal(formatZar(8550), "R85.50");
});

test("urgentBadgeText, roleBadgeMeta and WhatsApp inquiry URL format cleanly", () => {
  assert.equal(
    urgentBadgeText({ urgentAvailable: true, urgentMaxGuests: 350, urgentLeadTimeHours: 3 }),
    "Urgent ready · Up to 350 guests in 3h",
  );
  assert.equal(urgentBadgeText({ urgentAvailable: false, urgentMaxGuests: null, urgentLeadTimeHours: null }), null);
  assert.deepEqual(roleBadgeMeta("ORGANIZER"), { label: "Organiser", tone: "gold" });
  assert.deepEqual(roleBadgeMeta("MEMBER"), { label: "Member", tone: "muted" });
  assert.equal(
    buildWhatsAppInquiryUrl("082 123 4567", "Hi there"),
    "https://wa.me/27821234567?text=Hi%20there",
  );
});

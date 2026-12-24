import assert from "node:assert/strict";
import test from "node:test";
import {
  buildPreviewInsights,
  canUnlockSection,
  formatPeakSlot,
  partnerShopLimitLabel,
  PREVIEW_SAMPLE_PLANS,
  tierBadgeMeta,
} from "../src/lib/organizer-tiers";

test("tier hierarchy gates insights sections accurately", () => {
  assert.equal(canUnlockSection("FREE", "TIER_1"), false);
  assert.equal(canUnlockSection("TIER_1", "TIER_1"), true);
  assert.equal(canUnlockSection("TIER_1", "TIER_2"), false);
  assert.equal(canUnlockSection("TIER_2", "TIER_2"), true);
  assert.equal(canUnlockSection("TIER_2", "TIER_3"), false);
  assert.equal(canUnlockSection("TIER_3", "TIER_3"), true);
});

test("preview insights strictly lock higher-tier sections without leaking data", () => {
  const freeIns = buildPreviewInsights("FREE");
  assert.equal(freeIns.tier1.locked, true);
  assert.equal(freeIns.tier1.data, null);
  assert.equal(freeIns.tier2.locked, true);
  assert.equal(freeIns.tier2.data, null);
  assert.equal(freeIns.tier3.locked, true);
  assert.equal(freeIns.tier3.data, null);
  assert.match(freeIns.popiaNotice, /POPIA/i);

  const t1 = buildPreviewInsights("TIER_1");
  assert.equal(t1.tier1.locked, false);
  assert.ok(t1.tier1.data);
  assert.equal(t1.tier2.locked, true);
  assert.equal(t1.tier2.data, null);

  const t3 = buildPreviewInsights("TIER_3");
  assert.equal(t3.tier3.locked, false);
  assert.ok(t3.tier3.data);
  assert.equal(t3.tier3.data?.featuredExploreEligible, true);
});

test("tier badges and partner shop limits match ZAR plan definitions", () => {
  assert.equal(PREVIEW_SAMPLE_PLANS.length, 4);
  assert.equal(PREVIEW_SAMPLE_PLANS[1].monthlyPriceCents, 14900);
  assert.equal(PREVIEW_SAMPLE_PLANS[2].monthlyPriceCents, 39900);
  assert.equal(PREVIEW_SAMPLE_PLANS[3].monthlyPriceCents, 89900);

  assert.equal(tierBadgeMeta("FREE").show, false);
  assert.equal(tierBadgeMeta("TIER_1").emblem, "SILVER_TICK");
  assert.equal(tierBadgeMeta("TIER_2").emblem, "GOLD_TICK");
  assert.equal(tierBadgeMeta("TIER_3").emblem, "CROWN_GOLD");

  assert.equal(partnerShopLimitLabel(0), "No partner Shops");
  assert.equal(partnerShopLimitLabel(2), "Up to 2 partner Shops / event");
  assert.equal(partnerShopLimitLabel(-1), "Unlimited partner Shops");
  assert.equal(formatPeakSlot("Friday", 18), "Friday · 18:00 SAST");
});

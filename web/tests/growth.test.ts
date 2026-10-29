import { test } from "node:test";
import assert from "node:assert/strict";
import { campaignProblem, dayBars, featuredPrice, utmFrom } from "../src/lib/growth";

test("utm capture", () => {
  assert.deepEqual(utmFrom("?utm_source=Instagram&utm_medium=story&utm_campaign=Jazz Fest"), { utmSource: "instagram", utmMedium: "story", utmCampaign: "jazzfest" });
  assert.equal(utmFrom("?x=1"), null);
  assert.equal(utmFrom("", "https://www.twitter.com/x")?.utmSource, "twitter");
  assert.equal(utmFrom("", "https://azantix.co.za/"), null);
});

test("sales bars fill empty days", () => {
  const bars = dayBars([{ day: "2026-10-01", orders: 1, tickets: 4, revenue: 400 }, { day: "2026-10-03", orders: 1, tickets: 2, revenue: 200 }]);
  assert.equal(bars.length, 3);
  assert.deepEqual(bars.map((b) => b.height), [100, 0, 50]);
});

test("campaign checks and featured price", () => {
  assert.equal(campaignProblem("email", "", "Hi"), "Give the email a subject");
  assert.equal(campaignProblem("sms", "", "x".repeat(481)), "Keep SMS to 480 characters");
  assert.equal(campaignProblem("sms", "", "Doors at 7"), null);
  assert.equal(featuredPrice(1), 499);
  assert.equal(featuredPrice(4), 1596.8);
});

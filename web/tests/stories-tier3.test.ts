import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canUseRecurringStories,
  groupStoriesByAuthor,
  parseStoryDays,
  recurrenceLabel,
  storyAge,
  toggleStoryDay,
  type UserStory,
} from "../src/lib/stories";
import { PREVIEW_SAMPLE_PLANS, tierEntitlements } from "../src/lib/organizer-tiers";

test("recurrence labels", () => {
  assert.equal(recurrenceLabel("DAILY", null), "Repeats daily");
  assert.equal(recurrenceLabel("WEEKLY", "FRI,SAT,SUN"), "Repeats every Fri, Sat & Sun");
  assert.equal(recurrenceLabel("WEEKLY", "SUN"), "Repeats every Sun");
  assert.equal(recurrenceLabel("WEEKLY", "MON,TUE,WED,THU,FRI,SAT,SUN"), "Repeats every day");
  assert.equal(recurrenceLabel("NONE", null), "");
});

test("day selection toggles in Monday-first order and drops invalid days", () => {
  assert.deepEqual(parseStoryDays("sun, fri,SAT,fri,xyz"), ["FRI", "SAT", "SUN"]);
  assert.deepEqual(toggleStoryDay(["FRI", "SUN"], "SAT"), ["FRI", "SAT", "SUN"]);
  assert.deepEqual(toggleStoryDay(["FRI", "SAT"], "FRI"), ["SAT"]);
  assert.deepEqual(parseStoryDays(["Wednesday", "monday"]), ["MON", "WED"]);
});

test("Tier 3 entitlement helper unlocks Recurring Stories only for Premier Promoter", () => {
  assert.equal(tierEntitlements("TIER_3").recurringStories, true);
  assert.equal(tierEntitlements("TIER_2").recurringStories, false);
  assert.equal(tierEntitlements("TIER_1").recurringStories, false);
  assert.equal(tierEntitlements("FREE").recurringStories, false);
  assert.equal(tierEntitlements(null).recurringStories, false);
  const t3 = PREVIEW_SAMPLE_PLANS.find((p) => p.tier === "TIER_3")!;
  assert.ok(t3.features.includes("Recurring Stories — auto-republish daily or weekly on the Home strip"));
  for (const p of PREVIEW_SAMPLE_PLANS.filter((p) => p.tier !== "TIER_3")) {
    assert.ok(!p.features.some((f) => f.startsWith("Recurring Stories")));
  }
});

test("client gating hint uses server entitlement, tier or admin role", () => {
  assert.equal(canUseRecurringStories("TIER_3"), true);
  assert.equal(canUseRecurringStories("TIER_2"), false);
  assert.equal(canUseRecurringStories("FREE", "super_admin"), true);
  assert.equal(canUseRecurringStories("FREE", "buyer", true), true);
  assert.equal(canUseRecurringStories("FREE", "buyer", false), false);
});

function story(id: string, userId: string, createdAt: string, extra: Partial<UserStory> = {}): UserStory {
  return {
    id,
    userId,
    displayName: "User " + userId,
    isRecurring: false,
    recurrenceRule: "NONE",
    recurrenceActive: false,
    createdAt,
    reactionCount: 0,
    replyCount: 0,
    viewCount: 0,
    isOwner: false,
    ...extra,
  };
}

test("stories group by author, oldest first within a group, and flag recurring authors", () => {
  const groups = groupStoriesByAuthor([
    story("a2", "u1", "2026-12-25T10:00:00Z"),
    story("b1", "u2", "2026-12-25T09:00:00Z", { isRecurring: true, recurrenceRule: "DAILY" }),
    story("a1", "u1", "2026-12-25T08:00:00Z"),
  ]);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].stories.map((s) => s.id), ["a1", "a2"]);
  assert.equal(groups[0].isRecurring, false);
  assert.equal(groups[1].isRecurring, true);
});

test("story age label", () => {
  const now = Date.parse("2026-12-25T12:00:00Z");
  assert.equal(storyAge("2026-12-25T09:00:00Z", now), "3h");
  assert.equal(storyAge("2026-12-25T11:15:00Z", now), "45m");
});

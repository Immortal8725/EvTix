import test from "node:test";
import assert from "node:assert/strict";
import {
  formatCompactChatDate,
  formatDeltaLabel,
  formatZarFromCents,
  isWithin24Hours,
  reactionEmojiChar,
  ringStrokeDashoffset,
} from "../src/lib/social-suite";

test("formats ZAR amounts from cents honestly", () => {
  assert.match(formatZarFromCents(0), /^R0[.,]00$/);
  assert.ok(formatZarFromCents(125050).includes("250"));
});

test("formats trend deltas with clear arrows", () => {
  assert.deepEqual(formatDeltaLabel(22), { text: "↑ 22%", direction: "up" });
  assert.deepEqual(formatDeltaLabel(-15), { text: "↓ 15%", direction: "down" });
  assert.deepEqual(formatDeltaLabel(0), { text: "0%", direction: "flat" });
});

test("maps reaction codes to emoji characters", () => {
  assert.equal(reactionEmojiChar("HEART"), "❤️");
  assert.equal(reactionEmojiChar("FIRE"), "🔥");
  assert.equal(reactionEmojiChar("CLAP"), "👏");
  assert.equal(reactionEmojiChar("LAUGH"), "😂");
  assert.equal(reactionEmojiChar("HYPE"), "🙌");
});

test("groups timestamps within 24 hours as New", () => {
  const now = new Date("2026-12-25T12:00:00Z");
  assert.equal(isWithin24Hours("2026-12-25T08:00:00Z", now), true);
  assert.equal(isWithin24Hours("2026-12-23T10:00:00Z", now), false);
  assert.equal(isWithin24Hours(null, now), false);
});

test("formats compact Messenger-style dates", () => {
  const now = new Date(2026, 11, 25, 14, 30, 0);
  const today = new Date(2026, 11, 25, 9, 5, 0).toISOString();
  assert.equal(formatCompactChatDate(today, now), "09:05");

  const twoDaysAgo = new Date(2026, 11, 23, 10, 0, 0).toISOString();
  assert.equal(formatCompactChatDate(twoDaysAgo, now), "Wed");

  const older = new Date(2026, 11, 15, 10, 0, 0).toISOString();
  assert.equal(formatCompactChatDate(older, now), "15 Dec");
});

test("computes bounded SVG progress ring offsets", () => {
  const zero = ringStrokeDashoffset(0, 10, 34);
  assert.equal(zero.ratio, 0);
  assert.ok(Math.abs(zero.offset - zero.circumference) < 0.001);

  const half = ringStrokeDashoffset(5, 10, 34);
  assert.equal(half.ratio, 0.5);
  assert.ok(Math.abs(half.offset - half.circumference / 2) < 0.001);

  const capped = ringStrokeDashoffset(20, 10, 34);
  assert.equal(capped.ratio, 1);
  assert.ok(Math.abs(capped.offset) < 0.001);
});

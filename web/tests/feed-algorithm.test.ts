import { test } from "node:test";
import assert from "node:assert/strict";
import {
  feedbackToastMessage,
  followingLocally,
  freshness,
  parseFeedMode,
  rankLocally,
  reasonChipLabel,
  sameCity,
  scorePostLocally,
  weightedEngagement,
} from "../src/lib/feed-algorithm";
import type { SocialPost } from "../src/lib/shops";

const NOW = Date.parse("2026-12-25T08:00:00Z");

function post(id: string, extra: Partial<SocialPost> = {}): SocialPost {
  return {
    id,
    authorUserId: "author-" + id,
    authorRoleBadge: "MEMBER",
    caption: "Post " + id,
    city: "Pretoria",
    likeCount: 0,
    likedByMe: false,
    createdAt: new Date(NOW - 2 * 3_600_000).toISOString(),
    ...extra,
  };
}

function hoursAgo(h: number) {
  return new Date(NOW - h * 3_600_000).toISOString();
}

test("feed mode defaults to for_you", () => {
  assert.equal(parseFeedMode(null), "for_you");
  assert.equal(parseFeedMode("following"), "following");
  assert.equal(parseFeedMode("weird"), "for_you");
});

test("freshness decays over 24-72 hours", () => {
  assert.ok(freshness(1) > freshness(24));
  assert.ok(freshness(24) > freshness(72));
  assert.equal(freshness(0), 1 / Math.pow(2, 1.35));
});

test("weighted engagement favours reposts and comments", () => {
  assert.equal(weightedEngagement({ likeCount: 2, commentCount: 1, repostCount: 1 }), 5 + 4 + 3);
});

test("local posts are boosted and new local posts get a starter push", () => {
  const local = scorePostLocally(post("a", { createdAt: hoursAgo(20) }), "Pretoria", NOW);
  const far = scorePostLocally(post("b", { city: "Cape Town", createdAt: hoursAgo(20) }), "Pretoria", NOW);
  assert.ok(local.score > far.score);
  assert.equal(local.reason, "Near you · Pretoria");
  const fresh = scorePostLocally(post("c", { createdAt: hoursAgo(2) }), "pretoria", NOW);
  assert.equal(fresh.reason, "New local post");
  assert.ok(sameCity("Hatfield, Pretoria", "Pretoria"));
});

test("engaged posts break out nationally", () => {
  const trending = scorePostLocally(
    post("t", { city: "Durban", repostCount: 2, createdAt: hoursAgo(10) }),
    "Pretoria",
    NOW,
  );
  const quiet = scorePostLocally(post("q", { city: "Durban", createdAt: hoursAgo(10) }), "Pretoria", NOW);
  assert.equal(trending.reason, "Trending");
  assert.ok(trending.score - quiet.score > 2.5);
});

test("diversity cap keeps one author to two posts in the first ten", () => {
  const posts: SocialPost[] = [];
  for (let i = 0; i < 5; i++) {
    posts.push(post("spam" + i, { authorUserId: "prolific", likeCount: 10, createdAt: hoursAgo(1 + i * 0.1) }));
  }
  for (let i = 0; i < 12; i++) posts.push(post("o" + i, { createdAt: hoursAgo(3 + i * 0.1) }));
  const ranked = rankLocally(posts, "Pretoria", NOW);
  assert.equal(ranked.length, posts.length);
  const top = ranked.slice(0, 10).filter((p) => p.authorUserId === "prolific").length;
  assert.equal(top, 2);
});

test("following feed is newest first and only includes followed accounts", () => {
  const posts = [
    post("a", { authorUserId: "f1", createdAt: hoursAgo(5) }),
    post("b", { authorUserId: "stranger", createdAt: hoursAgo(1) }),
    post("c", { authorUserId: "me", createdAt: hoursAgo(3) }),
    post("d", { authorUserId: "f1", createdAt: hoursAgo(0.5) }),
  ];
  const out = followingLocally(posts, "me", ["f1"]);
  assert.deepEqual(out.map((p) => p.id), ["d", "c", "a"]);
  assert.equal(out[0].rankingReason, "Following");
  assert.equal(out[1].rankingReason, null);
  assert.deepEqual(followingLocally(posts, "me", []), [out[1]]);
});

test("ranking reason chips are short and friendly", () => {
  assert.equal(reasonChipLabel("Near you · Pretoria"), "Near Pretoria");
  assert.equal(reasonChipLabel("Trending"), "Trending");
  assert.equal(reasonChipLabel(null), null);
  assert.match(feedbackToastMessage("MUTE_AUTHOR", "kasi"), /Muted @kasi/);
});

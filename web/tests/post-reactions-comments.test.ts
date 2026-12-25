import { test } from "node:test";
import assert from "node:assert/strict";
import {
  POST_REACTIONS,
  applyReaction,
  applyReactionResponse,
  cleanComment,
  currentReaction,
  emptyReactionCounts,
  engagementErrorMessage,
  optimisticReact,
  postReactionCounts,
  relativeTime,
  totalReactions,
  withCommentCount,
} from "../src/lib/post-engagement";
import type { SocialPost } from "../src/lib/shops";

function post(extra: Partial<SocialPost> = {}): SocialPost {
  return {
    id: "p1",
    authorUserId: "u1",
    authorRoleBadge: "MEMBER",
    caption: "Awesome day",
    city: "Pretoria",
    likeCount: 0,
    likedByMe: false,
    ...extra,
  };
}

test("the post reaction tray offers Love, Fire, Clap, Laugh and Hype", () => {
  assert.deepEqual(POST_REACTIONS.map((r) => r.emoji), ["❤️", "🔥", "👏", "😂", "🙌"]);
  assert.deepEqual(POST_REACTIONS.map((r) => r.key), ["HEART", "FIRE", "CLAP", "LAUGH", "HYPE"]);
});

test("reaction transitions: add, switch and toggle off", () => {
  const added = applyReaction({ myReaction: null, reactionCounts: emptyReactionCounts() }, "HEART");
  assert.equal(added.myReaction, "HEART");
  assert.equal(added.reactionCounts.HEART, 1);

  const switched = applyReaction(added, "FIRE");
  assert.equal(switched.myReaction, "FIRE");
  assert.equal(switched.reactionCounts.HEART, 0);
  assert.equal(switched.reactionCounts.FIRE, 1);
  assert.equal(totalReactions(switched.reactionCounts), 1);

  const removed = applyReaction(switched, "FIRE");
  assert.equal(removed.myReaction, null);
  assert.equal(removed.reactionCounts.FIRE, 0);
});

test("optimistic post update keeps likeCount equal to total reactions", () => {
  const p = post({ likeCount: 2, reactionCounts: { HEART: 1, FIRE: 1, CLAP: 0, LAUGH: 0, HYPE: 0 } });
  const liked = optimisticReact(p, "HEART");
  assert.equal(liked.myReaction, "HEART");
  assert.equal(liked.likedByMe, true);
  assert.equal(liked.likeCount, 3);
  const unliked = optimisticReact(liked, "HEART");
  assert.equal(unliked.myReaction, null);
  assert.equal(unliked.likedByMe, false);
  assert.equal(unliked.likeCount, 2);
});

test("removing a reaction never drops a count below zero", () => {
  const p = post({ myReaction: "CLAP", likedByMe: true, reactionCounts: emptyReactionCounts() });
  const next = optimisticReact(p, "CLAP");
  assert.equal(next.reactionCounts?.CLAP, 0);
});

test("older API responses without reaction fields fall back to the heart like", () => {
  const legacy = post({ likeCount: 4, likedByMe: true });
  assert.equal(currentReaction(legacy), "HEART");
  assert.equal(postReactionCounts(legacy).HEART, 4);
  assert.equal(currentReaction(post({ likedByMe: true, myReaction: null })), null);
  assert.equal(currentReaction(post({ likedByMe: true, myReaction: "HYPE" })), "HYPE");
});

test("server reaction response replaces the optimistic state", () => {
  const p = optimisticReact(post(), "FIRE");
  const synced = applyReactionResponse(p, {
    myReaction: "FIRE",
    reactionCounts: { HEART: 2, FIRE: 3, CLAP: 0, LAUGH: 1, HYPE: 0 },
    liked: true,
    likeCount: 6,
  });
  assert.equal(synced.myReaction, "FIRE");
  assert.equal(synced.likeCount, 6);
  assert.equal(synced.reactionCounts?.HEART, 2);
  const cleared = applyReactionResponse(synced, { myReaction: null, reactionCounts: emptyReactionCounts(), liked: false, likeCount: 0 });
  assert.equal(cleared.myReaction, null);
  assert.equal(cleared.likedByMe, false);
});

test("comment counts increase, decrease and never go below zero", () => {
  const p = post({ commentCount: 1 });
  assert.equal(withCommentCount(p, 1).commentCount, 2);
  assert.equal(withCommentCount(p, -1).commentCount, 0);
  assert.equal(withCommentCount(post({ commentCount: 0 }), -1).commentCount, 0);
  assert.equal(withCommentCount(p, 0, 7).commentCount, 7);
  assert.equal(withCommentCount(post(), 1).commentCount, 1);
});

test("comment text is trimmed and blank comments are rejected", () => {
  assert.equal(cleanComment("  Lekker!  "), "Lekker!");
  assert.equal(cleanComment("   \n "), null);
  assert.equal(cleanComment(""), null);
});

test("reaction and comment errors are shown instead of swallowed", () => {
  const unauth = Object.assign(new Error("Sign in to continue"), { status: 401 });
  assert.deepEqual(engagementErrorMessage(unauth, "react"), { message: "Sign in to react", signIn: true });
  assert.deepEqual(engagementErrorMessage(unauth, "comment"), { message: "Sign in to comment", signIn: true });

  const forbidden = Object.assign(new Error("You can only delete your own comments."), { status: 403 });
  assert.equal(engagementErrorMessage(forbidden, "delete").message, "You can only delete your own comments.");

  const network = new TypeError("Failed to fetch");
  assert.equal(engagementErrorMessage(network, "react").message, "Couldn't save your reaction. Please try again.");
  assert.equal(engagementErrorMessage(network, "react").signIn, false);
  assert.equal(engagementErrorMessage(network, "comment").message, "Couldn't post your comment. Please try again.");

  const bad = Object.assign(new Error("Comments can be up to 1000 characters."), { status: 400 });
  assert.equal(engagementErrorMessage(bad, "comment").message, "Comments can be up to 1000 characters.");
});

test("relative comment times are short", () => {
  const now = Date.parse("2026-12-25T10:00:00Z");
  assert.equal(relativeTime("2026-12-25T09:59:50Z", now), "now");
  assert.equal(relativeTime("2026-12-25T09:55:00Z", now), "5m");
  assert.equal(relativeTime("2026-12-25T07:00:00Z", now), "3h");
  assert.equal(relativeTime("2026-12-23T10:00:00Z", now), "2d");
  assert.equal(relativeTime(null, now), "");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { commentLinkLabel, postAuthorLines, showsRoleBadge } from "../src/lib/feed-card";

const src = (p: string) => readFileSync(join(__dirname, "..", "..", "src", p), "utf8");

test("a post header never prints the handle twice", () => {
  assert.deepEqual(postAuthorLines("@member_10deb5", "member_10deb5"), {
    primary: "@member_10deb5",
    showHandle: false,
    handle: "member_10deb5",
  });
  assert.equal(postAuthorLines("Member_10deb5", "member_10deb5").showHandle, false);
  assert.equal(postAuthorLines("", "member_10deb5").primary, "@member_10deb5");
  assert.equal(postAuthorLines(null, "member_10deb5").showHandle, false);
  const named = postAuthorLines("Thabo M", "member_10deb5");
  assert.equal(named.primary, "Thabo M");
  assert.equal(named.showHandle, true);
});

test("everyday role pills are hidden, meaningful badges stay", () => {
  for (const b of ["MEMBER", "member", "BUYER", "EXPLORER", "", null, undefined]) assert.equal(showsRoleBadge(b), false, String(b));
  for (const b of ["ORGANIZER", "CATERING", "SERVICES", "SHOP"]) assert.equal(showsRoleBadge(b), true, b);
});

test("comment link wording matches between post and event cards", () => {
  assert.equal(commentLinkLabel(0), "Add a comment");
  assert.equal(commentLinkLabel(1), "View 1 comment");
  assert.equal(commentLinkLabel(4), "View all 4 comments");
  assert.match(src("components/home-event-feed.tsx"), /commentLinkLabel\(total\)/);
  assert.match(src("components/wall-post-card.tsx"), /commentLinkLabel\(commentCount\)/);
});

test("Social Post cards use the clean icon action bar with no duplicate reaction pills", () => {
  const card = src("components/wall-post-card.tsx");
  assert.doesNotMatch(card, /Reaction count pills/);
  assert.doesNotMatch(card, /rounded-full border px-3 text-xs font-semibold/);
  assert.doesNotMatch(card, /<span>Repost<\/span>/);
  assert.match(card, /aria-label="Choose a reaction"/);
  assert.match(card, /size-11 items-center justify-center rounded-full/);
  assert.match(card, /fill-\[var\(--action-text\)\]/);
});

test("Social Post cards drop the MEMBER badge and the floating Trending row", () => {
  const card = src("components/wall-post-card.tsx");
  assert.match(card, /\{showBadge && \(/);
  assert.doesNotMatch(card, /reasonLabel && \(\s*<p className="mt-2\.5">/);
  assert.match(card, /data-layout=\{layout\}/);
  assert.match(card, /border-b border-line bg-\[var\(--bg\)\] pb-3/);
});

test("Home and \/posts feeds render full-bleed Social Post cards", () => {
  assert.match(src("components/home-community-posts.tsx"), /layout="feed"/);
  assert.match(src("components/posts-feed.tsx"), /layout="feed"/);
  assert.doesNotMatch(src("components/home-community-posts.tsx"), /max-w-xl border-b border-line px-4/);
});

test("Home Event posters are never cropped horizontally", () => {
  const feed = src("components/home-event-feed.tsx");
  assert.match(feed, /data-testid="feed-event-poster"/);
  assert.match(feed, /max-h-\[520px\] w-full object-contain/);
  assert.doesNotMatch(feed, /feed-post-photo aspect-\[4\/5\] h-auto" size="hero" fit="cover"/);
});

test("sticky mobile header sits above the feed with a solid background", () => {
  assert.match(src("components/shell.tsx"), /sticky top-0 z-40 border-b border-line bg-page/);
});

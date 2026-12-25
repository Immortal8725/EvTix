import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildProfileGridTabs,
  classifyGridTile,
  extractBioLinks,
  formatStatCount,
  postBelongsToProfile,
  prependUniquePost,
  profileDashboardSummary,
} from "../src/lib/profile-grid";
import { PREVIEW_SAMPLE_WALL, type SocialPost } from "../src/lib/shops";

const makePost = (overrides: Partial<SocialPost> = {}): SocialPost => ({
  id: "post-1",
  authorUserId: "u-1",
  authorHandle: "zan_eli_726a21",
  authorName: "Zan Eli",
  authorRoleBadge: "MEMBER",
  caption: "Awesome day in Pretoria",
  imageUrl: "https://example.com/photo.jpg",
  city: "Pretoria",
  likeCount: 3,
  likedByMe: false,
  ...overrides,
});

describe("Instagram Profile Grid helpers", () => {
  it("builds 3 tabs when user owns a shop or is viewing own profile", () => {
    const selfTabs = buildProfileGridTabs(
      { posts: [], shops: [], events: [], roles: { canPostPersonal: true, canPostAsShop: false, canPostAsOrganizer: false } },
      { isSelf: true },
    );
    assert.deepEqual(selfTabs.map((t) => t.id), ["posts", "shop", "activity"]);
    assert.equal(selfTabs[2].label, "Events & Tickets");

    const previewTabs = buildProfileGridTabs(PREVIEW_SAMPLE_WALL, { isSelf: false });
    assert.deepEqual(previewTabs.map((t) => t.id), ["posts", "shop", "activity"]);
    assert.equal(previewTabs[0].count, PREVIEW_SAMPLE_WALL.posts.length);
  });

  it("hides shop tab on another user's profile when they have no shop", () => {
    const tabs = buildProfileGridTabs(
      { posts: [makePost()], shops: [], events: [], roles: { canPostPersonal: true, canPostAsShop: false, canPostAsOrganizer: false } },
      { isSelf: false },
    );
    assert.deepEqual(tabs.map((t) => t.id), ["posts", "activity"]);
    assert.equal(tabs[1].label, "Reposts");
  });

  it("classifies photo, repost-photo, and text-only quote tiles accurately", () => {
    const photoTile = classifyGridTile(makePost());
    assert.equal(photoTile.kind, "photo");
    assert.equal(photoTile.isRepost, false);
    assert.equal(photoTile.imageUrl, "https://example.com/photo.jpg");

    const quoteTile = classifyGridTile(makePost({ id: "p-quote", imageUrl: null, caption: "Big weekend ahead!" }));
    assert.equal(quoteTile.kind, "quote");
    assert.equal(quoteTile.imageUrl, null);
    assert.equal(quoteTile.excerpt, "Big weekend ahead!");

    const repostTile = classifyGridTile(
      makePost({
        id: "p-repost",
        imageUrl: null,
        repostedEvent: {
          id: "ev-1",
          slug: "amapiano-night",
          title: "Amapiano Night",
          category: "Music",
          city: "Pretoria",
          venueName: "Rooftop",
          startDateTime: "2026-12-30T18:00:00Z",
          bannerImageUrl: "https://example.com/event.jpg",
        },
      }),
    );
    assert.equal(repostTile.kind, "repost-photo");
    assert.equal(repostTile.isRepost, true);
    assert.equal(repostTile.imageUrl, "https://example.com/event.jpg");
    assert.equal(repostTile.badgeText, "Event");
  });

  it("extracts clickable links from bio text cleanly", () => {
    const res = extractBioLinks("I am the clear image of the Most High\nimmortal8725.github.io");
    assert.equal(res.text, "I am the clear image of the Most High");
    assert.equal(res.links.length, 1);
    assert.equal(res.links[0].label, "immortal8725.github.io");
    assert.equal(res.links[0].href, "https://immortal8725.github.io");
  });

  it("formats social stat counts honestly without fabricating values", () => {
    assert.equal(formatStatCount(0), "0");
    assert.equal(formatStatCount(249), "249");
    assert.equal(formatStatCount(1240), "1.2K");
    assert.equal(formatStatCount(15400), "15K");
  });

  it("builds honest dashboard summary from real wall counts", () => {
    const summary = profileDashboardSummary({
      posts: [makePost()],
      shops: [PREVIEW_SAMPLE_WALL.shops[0]],
      events: [],
    });
    assert.match(summary, /1 post/);
    assert.match(summary, /1 shop/);
    assert.doesNotMatch(summary, /views/i);
  });
});

describe("Instant post-created feed updates", () => {
  it("prepends newly published posts without duplicating existing IDs", () => {
    const p1 = makePost({ id: "p-1", caption: "First" });
    const p2 = makePost({ id: "p-2", caption: "Second" });
    const updated = prependUniquePost([p1], p2);
    assert.deepEqual(updated.map((p) => p.id), ["p-2", "p-1"]);

    const deduped = prependUniquePost(updated, { ...p1, caption: "First updated" });
    assert.deepEqual(deduped.map((p) => p.id), ["p-1", "p-2"]);
    assert.equal(deduped[0].caption, "First updated");
  });

  it("matches posts to their author's profile by userId or normalized handle", () => {
    const post = makePost({ authorUserId: "u-726", authorHandle: "Zan_Eli_726a21" });
    assert.equal(postBelongsToProfile(post, { userId: "u-726", handle: "other" }), true);
    assert.equal(postBelongsToProfile(post, { userId: "u-other", handle: "@zan_eli_726a21" }), true);
    assert.equal(postBelongsToProfile(post, { userId: "u-other", handle: "someone_else" }), false);
  });
});

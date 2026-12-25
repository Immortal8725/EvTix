import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addTaggedHandle,
  backgroundOption,
  canPublishPost,
  feelingEmoji,
  initialsFor,
  POST_BACKGROUNDS,
  POST_FEELINGS,
  showsBackgroundCard,
  signInHref,
  taggedSummary,
} from "../src/lib/post-composer";

describe("New post composer helpers", () => {
  it("offers the real feelings and Azantix background styles", () => {
    assert.equal(POST_FEELINGS.length, 10);
    assert.ok(POST_FEELINGS.some((f) => f.label === "Excited"));
    assert.deepEqual(
      POST_BACKGROUNDS.map((b) => b.key),
      ["gold-obsidian", "sunset", "royal", "emerald", "crimson"],
    );
    assert.equal(backgroundOption("sunset")?.label, "Sunset Amber");
    assert.equal(backgroundOption("not-a-style"), null);
    assert.equal(backgroundOption(null), null);
  });

  it("shows a background card only for text-only posts", () => {
    assert.equal(showsBackgroundCard({ backgroundStyle: "royal", caption: "Sharp sharp" }), true);
    assert.equal(showsBackgroundCard({ backgroundStyle: "royal", caption: "Sharp sharp", imageUrl: "/p.jpg" }), false);
    assert.equal(showsBackgroundCard({ backgroundStyle: null, caption: "Hi" }), false);
    assert.equal(showsBackgroundCard({ backgroundStyle: "royal", caption: "  " }), false);
  });

  it("enables Post only when signed in with text or a photo and no upload running", () => {
    assert.equal(canPublishPost({ caption: "", imageUrl: "", photoBusy: false, signedIn: true }), false);
    assert.equal(canPublishPost({ caption: "Hello", imageUrl: "", photoBusy: false, signedIn: true }), true);
    assert.equal(canPublishPost({ caption: "", imageUrl: "/p.jpg", photoBusy: false, signedIn: true }), true);
    assert.equal(canPublishPost({ caption: "Hello", imageUrl: "", photoBusy: true, signedIn: true }), false);
    assert.equal(canPublishPost({ caption: "Hello", imageUrl: "", photoBusy: false, signedIn: false }), false);
  });

  it("normalises and de-duplicates tagged handles", () => {
    assert.deepEqual(addTaggedHandle([], "@Thabo.M"), ["thabo.m"]);
    assert.deepEqual(addTaggedHandle(["thabo.m"], "thabo.m"), ["thabo.m"]);
    assert.deepEqual(taggedSummary(["a", "b", "c", "d"]), { shown: ["a", "b"], extra: 2 });
  });

  it("builds initials and a safe sign-in return link", () => {
    assert.equal(initialsFor("Sandile Austin Bramwells"), "SB");
    assert.equal(initialsFor(""), "A");
    assert.equal(feelingEmoji("blessed"), "✨");
    assert.equal(signInHref("/"), "/login?next=%2F");
  });
});

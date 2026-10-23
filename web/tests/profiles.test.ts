import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkUpload, followButtonSnippet, followersLabel, growthPath, isKind, profilePath, profileSitemapUrls, safeEmbed, shareText,
} from "../src/lib/profiles";

test("profile paths use SA spelling and encode slugs", () => {
  assert.equal(profilePath("organiser", "ab c"), "/organiser/ab%20c");
  assert.ok(isKind("venue"));
  assert.ok(!isKind("organizer"));
});

test("sitemap urls skip empty slugs and bad kinds", () => {
  const urls = profileSitemapUrls([{ kind: "artist", slug: "dj-x" }, { kind: "artist", slug: null }, { kind: "user", slug: "x" }], "https://a.co.za");
  assert.deepEqual(urls, ["https://a.co.za/artist/dj-x"]);
});

test("only allowlisted privacy-friendly embeds render", () => {
  assert.ok(safeEmbed("https://www.youtube-nocookie.com/embed/abc123"));
  assert.equal(safeEmbed("https://evil.example/embed"), null);
  assert.equal(safeEmbed("javascript:alert(1)"), null);
  assert.equal(safeEmbed(undefined), null);
});

test("upload checks size, type and length", () => {
  assert.equal(checkUpload({ type: "video/mp4", size: 1000 }, 30), null);
  assert.ok(checkUpload({ type: "video/quicktime", size: 1000 }, 30));
  assert.ok(checkUpload({ type: "video/mp4", size: 51 * 1024 * 1024 }, 30));
  assert.ok(checkUpload({ type: "video/webm", size: 1000 }, 61));
});

test("follow snippet escapes the name", () => {
  const s = followButtonSnippet("artist", "dj-x", `<b>"X"</b>`, "https://a.co.za");
  assert.ok(s.includes("https://a.co.za/artist/dj-x"));
  assert.ok(!s.includes("<b>"));
});

test("labels and growth path", () => {
  assert.equal(followersLabel(1), "1 follower");
  assert.match(followersLabel(2), /2 followers/);
  assert.ok(shareText({ name: "DJ X", kind: "artist" }, "u").includes("DJ X"));
  assert.ok(growthPath([{ total: 0 }, { total: 5 }], 100, 50).startsWith("M"));
  assert.equal(typeof growthPath([], 100, 50), "string");
});

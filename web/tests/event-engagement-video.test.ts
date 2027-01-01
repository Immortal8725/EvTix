import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  batchIds,
  cleanEventComment,
  emptyEngagement,
  engagementMap,
  engagementsPath,
  optimisticToggle,
  signInToEngageHref,
  videoDurationProblem,
  videoFileProblem,
  videoSecondsForUpload,
  VIDEO_MAX_BYTES,
} from "../src/lib/event-engagement";

const src = (p: string) => readFileSync(join(__dirname, "..", "..", p), "utf8");

describe("Server-backed event engagement", () => {
  it("reads the batch response into a map keyed by event id", () => {
    const map = engagementMap({
      events: [
        { eventId: "a", likeCount: 3, saveCount: 1, goingCount: 2, commentCount: 4, liked: true, saved: false, going: true },
        { likeCount: "x" },
      ],
    });
    assert.deepEqual(map.a, { eventId: "a", likeCount: 3, saveCount: 1, goingCount: 2, commentCount: 4, liked: true, saved: false, going: true });
    assert.equal(Object.keys(map).length, 1);
    assert.deepEqual(engagementMap(null), {});
  });

  it("toggles optimistically and never drops a count below zero", () => {
    const start = emptyEngagement("a");
    const liked = optimisticToggle(start, "LIKE");
    assert.equal(liked.liked, true);
    assert.equal(liked.likeCount, 1);
    const unliked = optimisticToggle(liked, "LIKE");
    assert.equal(unliked.liked, false);
    assert.equal(unliked.likeCount, 0);
    const odd = optimisticToggle({ ...start, going: true, goingCount: 0 }, "GOING");
    assert.equal(odd.goingCount, 0);
    const saved = optimisticToggle(start, "SAVE");
    assert.equal(saved.saved, true);
    assert.equal(saved.likeCount, 0);
  });

  it("batches event ids and builds the engagements path", () => {
    const ids = Array.from({ length: 5 }, (_, i) => "00000000-0000-0000-0000-00000000000" + i);
    assert.deepEqual(batchIds([...ids, ids[0], "nope"], 2).map((b) => b.length), [2, 2, 1]);
    assert.equal(engagementsPath([ids[0], ids[1]]), "/api/v1/events/engagements?ids=" + ids[0] + "," + ids[1]);
  });

  it("validates comments at 1 to 500 characters", () => {
    assert.equal(cleanEventComment("  See   you there "), "See you there");
    assert.equal(cleanEventComment("   "), null);
    assert.equal(cleanEventComment("a".repeat(500))?.length, 500);
    assert.equal(cleanEventComment("a".repeat(501)), null);
  });

  it("sends signed-out visitors to sign in and back home", () => {
    assert.equal(signInToEngageHref("going"), "/login?next=%2F&reason=going");
  });

  it("home event feed no longer keeps Like, Save, Going or comments in localStorage", () => {
    const feed = src("src/components/home-event-feed.tsx");
    assert.doesNotMatch(feed, /localStorage/);
    assert.doesNotMatch(feed, /useLocalFlag|usePostReplies/);
    assert.match(feed, /engagementsPath/);
    assert.match(feed, /\/engage/);
    assert.match(feed, /\/comments/);
    assert.match(feed, /going\.on \? "bg-action text-action-fg"/);
  });
});

describe("Video posts up to 90 seconds", () => {
  it("accepts MP4, MOV and WebM up to 50 MB", () => {
    assert.equal(videoFileProblem({ name: "clip.mp4", type: "video/mp4", size: 1000 }), null);
    assert.equal(videoFileProblem({ name: "clip.webm", type: "video/webm", size: 1000 }), null);
    assert.equal(videoFileProblem({ name: "clip.mp4", type: "", size: 1000 }), null);
    assert.equal(videoFileProblem({ name: "clip.mov", type: "video/quicktime", size: 1000 }), null);
    assert.equal(videoFileProblem({ name: "IMG_0001.MOV", type: "", size: 1000 }), null);
    assert.equal(videoFileProblem({ name: "clip.3gp", type: "video/3gpp", size: 1000 }), null);
    assert.match(videoFileProblem({ name: "notes.pdf", type: "application/pdf", size: 1000 }) || "", /MP4, MOV or WebM/);
    assert.match(videoFileProblem({ name: "clip.mp4", type: "video/mp4", size: VIDEO_MAX_BYTES + 1 }) || "", /too big\. Max 50 MB \/ 90 seconds/);
    assert.match(videoFileProblem({ name: "clip.mp4", type: "video/mp4", size: 0 }) || "", /empty/);
  });

  it("rejects videos longer than 90 seconds", () => {
    assert.equal(videoDurationProblem(60), null);
    assert.equal(videoDurationProblem(90), null);
    assert.equal(videoDurationProblem(12.4), null);
    assert.equal(videoDurationProblem(Infinity), null);
    assert.match(videoDurationProblem(91.2) || "", /too long.*90 seconds/);
    assert.equal(videoSecondsForUpload(12.2), 13);
    assert.equal(videoSecondsForUpload(60.3), 61);
    assert.equal(videoSecondsForUpload(75.2), 76);
    assert.equal(videoSecondsForUpload(null), null);
  });

  it("composer offers Video (up to 90s) and post cards render the video", () => {
    const composer = src("src/components/new-post-composer.tsx");
    assert.match(composer, /Video \(up to \{VIDEO_MAX_SECONDS\}s\)/);
    assert.match(composer, /poster=\{videoPoster \|\| undefined\}/);
    assert.match(composer, /composer-video-input/);
    assert.match(composer, /<video/);
    assert.match(composer, /videoUrl: videoUrl \|\| null/);
    const card = src("src/components/wall-post-card.tsx");
    assert.match(card, /post\.videoUrl && \(/);
    assert.match(card, /playsInline\s+muted\s+preload="metadata"/);
  });
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { linkTarget, linkedPostId, postSharePath, postSharePreview, postShareText, splitLinks } from "../src/lib/post-share";

const src = (p: string) => readFileSync(join(__dirname, "..", "..", "src", p), "utf8");

function actionBar(source: string, marker: string) {
  const start = source.indexOf(marker);
  assert.ok(start >= 0, "action bar marker missing: " + marker);
  return source.slice(start, source.indexOf("</article>", start) > 0 ? undefined : undefined);
}

test("Home Event cards show Like, Comment, Repost, Send to, Share, then Save", () => {
  const feed = src("components/home-event-feed.tsx");
  const bar = feed.slice(feed.indexOf('<div className="flex items-center gap-1 px-2 pt-2">'));
  const row = bar.slice(0, bar.indexOf("InterestedButton"));
  const order = ["<LikeButton", "Comment on ", "<RepostEventButton", "<SendEventButton", "<ShareButton", "<SaveButton"].map((k) => row.indexOf(k));
  for (const i of order) assert.ok(i >= 0, "missing action in event bar");
  assert.deepEqual([...order].sort((a, b) => a - b), order, "event action order");
  assert.match(row, /feedIcon/);
});

test("Social Post feed cards show Heart, Comment, Repost, Send to, Share in the same order", () => {
  const card = src("components/wall-post-card.tsx");
  const start = card.indexOf("Action bar: same clean Instagram icon row");
  const row = card.slice(start, card.indexOf("<SendToModal", start));
  const order = ['title="Tap to love', 'title="Comment"', 'title="Repost"', 'title="Send to"', 'title="Share"'].map((k) => row.indexOf(k));
  for (const i of order) assert.ok(i >= 0, "missing action in post bar");
  assert.deepEqual([...order].sort((a, b) => a - b), order, "post action order");
  // Send to only on the full-bleed feed layout (Home and /posts), same 44px icon button.
  assert.match(row, /\{feed && \(\s*<button[\s\S]*?title="Send to"[\s\S]*?<Send className="size-6"/);
});

test("Repost on an Event card uses the existing event repost endpoint and asks signed-out users to sign in", () => {
  const feed = src("components/home-event-feed.tsx");
  const fn = feed.slice(feed.indexOf("function RepostEventButton"), feed.indexOf("function ShareButton"));
  assert.match(fn, /if \(!getToken\(\)\)/);
  assert.match(fn, /reason=repost/);
  assert.match(fn, /kind: "event"/);
  assert.match(fn, /<RepostModal/);
  assert.match(fn, /successMessage="Reposted to your feed"/);
  assert.match(fn, /setReposted\(true\)/);
  assert.match(fn, /#059669/);
  assert.match(src("lib/shops.ts"), /"\/api\/v1\/posts\/repost"/);
});

test("Send to on a Social Post card opens the same Send-to picker used by Event cards", () => {
  const card = src("components/wall-post-card.tsx");
  assert.match(card, /import \{ SendToModal \} from "@\/components\/social-phases-ui"/);
  assert.match(card, /kind="post"/);
  assert.match(card, /Sign in to send this post to a friend or squad/);
  const modal = src("components/social-phases-ui.tsx");
  assert.match(modal, /kind\?: "event" \| "story" \| "post"/);
  assert.match(modal, /export function SendEventButton/);
});

test("forwarded post text carries the author, caption preview and /posts?post=<id> link", () => {
  assert.equal(postSharePath("abc-123"), "/posts?post=abc-123");
  assert.equal(postSharePreview({ authorHandle: "thabo", caption: "Braai  this\nSaturday" }), "@thabo: Braai this Saturday");
  assert.equal(postSharePreview({ authorName: "Lerato", caption: "" }), "Post by Lerato");
  const long = postSharePreview({ authorHandle: "a", caption: "x".repeat(200) });
  assert.ok(long.endsWith("…") && long.length < 130);
  assert.equal(
    postShareText({ id: "p1", authorHandle: "thabo", caption: "Hello" }, "https://www.azantix.co.za/"),
    "@thabo: Hello\nhttps://www.azantix.co.za/posts?post=p1",
  );
});

test("/posts?post=<id> accepts safe ids only and the feed brings that post into view", () => {
  assert.equal(linkedPostId("0b7c-11"), "0b7c-11");
  assert.equal(linkedPostId("<script>"), null);
  assert.equal(linkedPostId(null), null);
  const feed = src("components/posts-feed.tsx");
  assert.match(feed, /linkedPostId\(searchParams\.get\("post"\)\)/);
  assert.match(feed, /scrollIntoView/);
  assert.match(src("components/wall-post-card.tsx"), /id=\{"post-" \+ post\.id\}/);
});

test("links in DM and squad messages are tappable", () => {
  const parts = splitLinks("Look @thabo\nhttps://www.azantix.co.za/posts?post=p1.");
  assert.deepEqual(parts, [
    { text: "Look @thabo\n" },
    { text: "https://www.azantix.co.za/posts?post=p1", href: "https://www.azantix.co.za/posts?post=p1" },
    { text: "." },
  ]);
  assert.deepEqual(linkTarget("https://www.azantix.co.za/posts?post=p1", "https://www.azantix.co.za"), {
    href: "/posts?post=p1",
    internal: true,
  });
  assert.equal(linkTarget("https://example.com/x", "https://www.azantix.co.za").internal, false);
  assert.match(src("app/messages/[id]/page.tsx"), /<ChatText text=\{m\.body\}/);
  assert.match(src("app/squads/[id]/page.tsx"), /<ChatText text=\{m\.body\}/);
});

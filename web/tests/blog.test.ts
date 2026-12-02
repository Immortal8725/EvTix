import { test } from "node:test";
import assert from "node:assert/strict";
import { articleJsonLd, blogPath, blogSitemapUrls, jsonLdString, plainSummary, renderMarkdown, rssFeed, safeHref, type BlogPost } from "../src/lib/blog";

const post: BlogPost = {
  id: "1", title: "Braai & beats <live>", slug: "braai-beats", excerpt: "A lekker Sunday.", body: "# Hi\n\nSome **bold** words.",
  tags: ["amapiano"], status: "published", publishedAt: "2026-11-01T10:00:00Z", authorName: "Sandile",
};

test("markdown strips raw html and scripts", () => {
  const html = renderMarkdown("<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>");
  assert.ok(!html.includes("<script"));
  assert.ok(!html.includes("<img src=x"));
  assert.ok(html.includes("&lt;script&gt;"));
});

test("markdown drops javascript and data links", () => {
  assert.ok(!renderMarkdown("[x](javascript:alert(1))").includes("href"));
  assert.ok(!renderMarkdown("![x](data:image/png;base64,AAA)").includes("<img"));
  assert.ok(!renderMarkdown("[x](//evil.example)").includes("href"));
  assert.equal(safeHref("/events/abc"), "/events/abc");
  assert.equal(safeHref("http://plain.example"), null);
});

test("markdown renders the supported subset", () => {
  const html = renderMarkdown("# Title\n\nHello **there** *you*.\n\n- one\n- two\n\n1. first\n\n> quote\n\n[Tickets](https://www.azantix.co.za/events/x)");
  assert.ok(html.includes("<h2>Title</h2>"));
  assert.ok(html.includes("<strong>there</strong>"));
  assert.ok(html.includes("<em>you</em>"));
  assert.ok(html.includes("<ul><li>one</li><li>two</li></ul>"));
  assert.ok(html.includes("<ol><li>first</li></ol>"));
  assert.ok(html.includes("<blockquote>quote</blockquote>"));
  assert.ok(html.includes('rel="noopener noreferrer nofollow"'));
});

test("json-ld is a BlogPosting and cannot close its script tag", () => {
  const ld = articleJsonLd(post, "https://www.azantix.co.za");
  assert.equal(ld["@type"], "BlogPosting");
  assert.deepEqual(ld.mainEntityOfPage, { "@type": "WebPage", "@id": "https://www.azantix.co.za/blog/braai-beats" });
  assert.equal(ld.inLanguage, "en-ZA");
  assert.equal(ld.publisher.logo.url, "https://www.azantix.co.za/brand/logo.png");
  assert.ok(!jsonLdString({ t: "</script><script>" }).includes("</script>"));
});

test("rss feed escapes titles and links each post", () => {
  const xml = rssFeed([post], "https://www.azantix.co.za");
  assert.ok(xml.includes("Braai &amp; beats &lt;live&gt;"));
  assert.ok(xml.includes("<link>https://www.azantix.co.za/blog/braai-beats</link>"));
  assert.ok(xml.includes("<language>en-za</language>"));
});

test("sitemap urls and summaries", () => {
  assert.deepEqual(blogSitemapUrls([{ slug: "a" }, { slug: null }], "https://x.co.za").map((u) => u.url), ["https://x.co.za/blog/a"]);
  assert.equal(blogPath("a b"), "/blog/a%20b");
  assert.equal(plainSummary({ excerpt: null, body: "# Hi [there](https://x)" }), "Hi there");
});

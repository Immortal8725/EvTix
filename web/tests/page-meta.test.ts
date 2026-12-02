/* eslint-disable @typescript-eslint/no-explicit-any -- metadata objects are inspected loosely in the test. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_OG_IMAGE, pageMeta } from "../src/lib/page-meta";

test("page metadata sets canonical, hreflang, Open Graph and Twitter together", () => {
  const m = pageMeta({ title: "Campus | Azantix", description: "About campus.", path: "/campus" }) as any;
  assert.deepEqual(m.title, { absolute: "Campus | Azantix" });
  assert.equal(m.description, "About campus.");
  assert.deepEqual(m.alternates, { canonical: "/campus", languages: { "en-ZA": "/campus", "x-default": "/campus" } });
  assert.equal(m.robots.index, true);
  assert.equal(m.robots.googleBot["max-image-preview"], "large");
  assert.equal(m.openGraph.locale, "en_ZA");
  assert.equal(m.openGraph.url, "/campus");
  assert.equal(m.openGraph.images[0].url, DEFAULT_OG_IMAGE);
  assert.equal(m.twitter.card, "summary_large_image");
  assert.equal(m.twitter.title, "Campus | Azantix");
});

test("noindex pages keep following links, and a page can bring its own picture", () => {
  const m = pageMeta({ title: "T", description: "D", path: "/x", index: false, image: "https://cdn.example/p.jpg", imageAlt: "Poster" }) as any;
  assert.deepEqual(m.robots, { index: false, follow: true });
  assert.equal(m.openGraph.images[0].url, "https://cdn.example/p.jpg");
  assert.equal(m.openGraph.images[0].alt, "Poster");
});

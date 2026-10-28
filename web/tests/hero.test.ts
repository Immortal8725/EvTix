import { test } from "node:test";
import assert from "node:assert/strict";
import { canOptimise, heroDate, swipeDirection, wrap } from "../src/lib/hero";

test("wrap loops both ways", () => {
  assert.equal(wrap(5, 5), 0);
  assert.equal(wrap(-1, 5), 4);
  assert.equal(wrap(2, 5), 2);
  assert.equal(wrap(3, 0), 0);
});

test("swipes need a sideways drag", () => {
  assert.equal(swipeDirection(-80, 5), -1);
  assert.equal(swipeDirection(80, 5), 1);
  assert.equal(swipeDirection(20, 0), 0);
  assert.equal(swipeDirection(60, 90), 0);
});

test("only known https hosts are optimised", () => {
  assert.equal(canOptimise("https://abc.supabase.co/storage/v1/object/public/azantix-media/p.jpg"), true);
  assert.equal(canOptimise("https://images.unsplash.com/photo-1"), true);
  assert.equal(canOptimise("http://abc.supabase.co/p.jpg"), false);
  assert.equal(canOptimise("/api/v1/media/abc"), false);
  assert.equal(canOptimise("https://evil.example/p.jpg"), false);
});

test("dates show in SAST", () => {
  assert.equal(heroDate("2026-11-14T17:00:00Z"), "Sat 14 Nov · 19:00");
  assert.equal(heroDate("nope"), "");
});

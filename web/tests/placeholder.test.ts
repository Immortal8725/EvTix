import { test } from "node:test";
import assert from "node:assert/strict";
import { PLACEHOLDER_TINTS, placeholderAlt, placeholderInitials, placeholderTint, titleHash } from "../src/lib/placeholder";

test("initials skip filler words and cap at two", () => {
  assert.equal(placeholderInitials("Amapiano After Dark — Braamfontein"), "AA");
  assert.equal(placeholderInitials("The Jazz Picnic"), "JP");
  assert.equal(placeholderInitials("TUT Campus Bash"), "TC");
  assert.equal(placeholderInitials("soweto"), "S");
  assert.equal(placeholderInitials("  "), "A");
  assert.equal(placeholderInitials("Ëish! Fest"), "ËF");
});

test("tint is stable, in range and ignores case and spaces", () => {
  const t = placeholderTint("Mamelodi Gospel Night");
  assert.equal(t, placeholderTint("  mamelodi gospel night "));
  for (const s of ["a", "b", "Soweto Comedy Live", "Umlazi Beach Braai", ""]) {
    const v = placeholderTint(s);
    assert.ok(v >= 0 && v < PLACEHOLDER_TINTS);
  }
  const spread = new Set(["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"].map(placeholderTint));
  assert.ok(spread.size >= 4, "titles spread over the tints");
});

test("hash matches the Flutter app (FNV-1a)", () => {
  assert.equal(titleHash(""), 2166136261);
  assert.equal(titleHash("azantix"), titleHash("Azantix"));
  assert.equal(titleHash("a"), 0xe40c292c);
});

test("alt text says there is no photo", () => {
  assert.equal(placeholderAlt("Soweto Comedy Live"), "Soweto Comedy Live: no photo yet, Azantix placeholder");
  assert.equal(placeholderAlt(""), "Azantix event, no photo yet");
});

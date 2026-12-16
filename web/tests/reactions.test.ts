import { test } from "node:test";
import assert from "node:assert/strict";
import { addReply, cleanReply, isReaction, nextReaction, parseReplies, reactionLabel, reactionStorageKey, REACTIONS } from "../src/lib/reactions";

test("the story and comment reactions match the social preview set", () => {
  assert.deepEqual(REACTIONS.map((r) => r.label), ["Love", "Fire", "Clap", "Laugh"]);
  assert.ok(isReaction("🔥"));
  assert.ok(!isReaction("👍"));
  assert.equal(reactionLabel("😂"), "Laugh");
});

test("reactions toggle: same one clears, another one switches", () => {
  assert.equal(nextReaction("", "🔥"), "🔥");
  assert.equal(nextReaction("🔥", "🔥"), "");
  assert.equal(nextReaction("🔥", "👏"), "👏");
});

test("reactions are stored per account and per item on this device", () => {
  assert.notEqual(reactionStorageKey("story", "u1", "e1"), reactionStorageKey("story", "u2", "e1"));
  assert.notEqual(reactionStorageKey("story", "u1", "x"), reactionStorageKey("review", "u1", "x"));
});

test("story replies are cleaned, capped and kept as a short list", () => {
  assert.equal(cleanReply("   "), null);
  assert.equal(cleanReply("  see   you  there "), "see you there");
  assert.equal(cleanReply("a".repeat(900))?.length, 500);
  let list = addReply([], "   ", "t0");
  assert.equal(list.length, 0);
  for (let i = 0; i < 25; i++) list = addReply(list, "r" + i, "t" + i);
  assert.equal(list.length, 20);
  assert.equal(list[19].text, "r24");
  assert.deepEqual(parseReplies("not json"), []);
  assert.deepEqual(parseReplies(JSON.stringify([{ text: "hi", at: "t" }, { bad: 1 }])), [{ text: "hi", at: "t" }]);
});

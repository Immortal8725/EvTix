import assert from "node:assert/strict";
import test from "node:test";
import { categoryLabel, rsvpLabel, squadJoinUrl, tokenizeMentions, visibilityLabel } from "../src/lib/social-phases.js";

test("tokenizeMentions splits @handles cleanly and ignores emails", () => {
  const tokens = tokenizeMentions("Pull through @Lerato_Ndlovu and @thabo.m99! mail@test.co.za stays plain.");
  const mentions = tokens.filter((t) => t.type === "mention");
  assert.equal(mentions.length, 2);
  assert.equal(mentions[0].handle, "lerato_ndlovu");
  assert.equal(mentions[1].handle, "thabo.m99");
});

test("squadJoinUrl builds canonical join links", () => {
  assert.equal(squadJoinUrl("ab12cd34"), "https://www.azantix.co.za/squads/join/AB12CD34");
});

test("RSVP, visibility and category labels match South African English UI copy", () => {
  assert.equal(rsvpLabel("GOING"), "Going");
  assert.equal(rsvpLabel("INTERESTED"), "Interested");
  assert.equal(rsvpLabel("DECIDING"), "Deciding");
  assert.equal(visibilityLabel("PUBLIC"), "Everyone");
  assert.equal(visibilityLabel("FRIENDS"), "Friends");
  assert.equal(visibilityLabel("CLOSE_FRIENDS"), "Close Friends");
  assert.equal(categoryLabel("CITY"), "City");
  assert.equal(categoryLabel("CAMPUS"), "Campus");
  assert.equal(categoryLabel("INTEREST"), "Interest");
});

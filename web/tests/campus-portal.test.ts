import { test } from "node:test";
import assert from "node:assert/strict";
import { ambassadorLink, needsReason, societyActions, societyNameProblem } from "../src/lib/campus-portal";

test("admin moves mirror the server", () => {
  assert.deepEqual(societyActions("pending"), ["approve", "reject"]);
  assert.deepEqual(societyActions("approved"), ["suspend"]);
  assert.deepEqual(societyActions("suspended"), ["restore"]);
  assert.deepEqual(societyActions("rejected"), []);
  assert.equal(needsReason("reject"), true);
  assert.equal(needsReason("approve"), false);
});

test("society names", () => {
  assert.equal(societyNameProblem("ab"), "Society names are 3 to 80 characters.");
  assert.equal(societyNameProblem("12345"), "Society names need letters.");
  assert.equal(societyNameProblem("  UCT   Jazz "), null);
});

test("ambassador links carry the code", () => {
  assert.equal(ambassadorLink("https://azantix.co.za/", "SIPHO 1"), "https://azantix.co.za/campus?ref=SIPHO%201");
  assert.equal(ambassadorLink("https://azantix.co.za", "X", "jazz"), "https://azantix.co.za/events/jazz?ref=X");
});

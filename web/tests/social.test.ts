import assert from "node:assert/strict";
import test from "node:test";
import { followButtonLabel, normalizeHandle, publicProfileUrl, validateHandleInput } from "../src/lib/social.js";

test("normalizeHandle strips leading @ and lowercases", () => {
  assert.equal(normalizeHandle("@Sandile_ZA"), "sandile_za");
  assert.equal(normalizeHandle("  @@Lebo.M99 "), "lebo.m99");
});

test("validateHandleInput enforces length, characters and reserved handles", () => {
  assert.equal(validateHandleInput("sandile_za"), null);
  assert.equal(validateHandleInput("lebo.m99"), null);
  assert.ok(validateHandleInput("ab"));
  assert.ok(validateHandleInput(".lead"));
  assert.ok(validateHandleInput("bad..dot"));
  assert.ok(validateHandleInput("has space"));
  assert.ok(validateHandleInput("admin"));
  assert.ok(validateHandleInput("azantix"));
});

test("publicProfileUrl builds canonical azantix.co.za/u/<handle> links", () => {
  assert.equal(publicProfileUrl("@Sandile_ZA"), "https://www.azantix.co.za/u/sandile_za");
  assert.equal(publicProfileUrl("thabo", "https://azantix.co.za/"), "https://azantix.co.za/u/thabo");
});

test("followButtonLabel reflects mutual friends, following, requested and follow back", () => {
  assert.equal(followButtonLabel("ACCEPTED", true, true), "Friends");
  assert.equal(followButtonLabel("ACCEPTED", false, false), "Following");
  assert.equal(followButtonLabel("PENDING", false, false), "Requested");
  assert.equal(followButtonLabel("NONE", true, false), "Follow back");
  assert.equal(followButtonLabel("NONE", false, false), "Follow");
});

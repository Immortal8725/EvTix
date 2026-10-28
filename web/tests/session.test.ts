import { test } from "node:test";
import assert from "node:assert/strict";
import { isStaffPath, needsUserRefresh, tokenFor } from "../src/lib/session";

test("door-staff token only goes to gate endpoints", () => {
  assert.equal(tokenFor("/api/v1/scan/validate", "me", "staff"), "staff");
  assert.equal(tokenFor("/api/v1/gate/nfc", "me", "staff"), "staff");
  assert.equal(tokenFor("/api/v1/door/audit?eventId=1", "me", "staff"), "staff");
  // The bug: role switch and admin calls were sent with the event PIN token.
  assert.equal(tokenFor("/api/v1/users/role", "me", "staff"), "me");
  assert.equal(tokenFor("/api/v1/admin/overview", "me", "staff"), "me");
  assert.equal(tokenFor("/api/v1/scanner-x", "me", "staff"), "me");
  assert.equal(isStaffPath("/api/v1/scanx"), false);
});

test("gate endpoints fall back to the person's own token when no PIN session", () => {
  assert.equal(tokenFor("/api/v1/door/sales", "me", null), "me");
  assert.equal(tokenFor("/api/v1/users/me", null, null), null);
});

test("placeholder gate user and users without roles are re-read", () => {
  assert.equal(needsUserRefresh({ id: "gate" }), true);
  assert.equal(needsUserRefresh({ id: "u1" }), true);
  assert.equal(needsUserRefresh({ id: "u1", roles: ["buyer", "super_admin"] }), false);
  assert.equal(needsUserRefresh(null), false);
});

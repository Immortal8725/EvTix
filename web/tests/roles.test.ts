import { test } from "node:test";
import assert from "node:assert/strict";
import { canSwitch, heldRoles, landingFor, sectionsFor } from "../src/lib/roles";

test("held roles are deduped with the active one first", () => {
  assert.deepEqual(heldRoles({ role: "super_admin", roles: ["buyer", "organizer", "super_admin", "scanner"] }), ["super_admin", "buyer", "organizer", "scanner"]);
});

test("switcher hides with one role", () => {
  assert.equal(canSwitch({ role: "buyer", roles: ["buyer"] }), false);
  assert.equal(canSwitch({ role: "buyer" }), false);
  assert.equal(canSwitch(null), false);
  assert.equal(canSwitch({ role: "buyer", roles: ["buyer", "organizer"] }), true);
});

test("each role lands on its home", () => {
  assert.equal(landingFor("buyer"), "/");
  assert.equal(landingFor("organizer"), "/organizer");
  assert.equal(landingFor("super_admin"), "/admin");
  assert.equal(landingFor("scanner"), "/scanner");
  assert.equal(landingFor("supervisor"), "/scanner");
});

test("admin sections only for the active admin role", () => {
  assert.equal(sectionsFor("buyer").length, 0);
  assert.ok(!sectionsFor("organizer").some((s) => s.links.some((l) => l.href.startsWith("/admin"))));
  assert.ok(sectionsFor("super_admin")[0].links.some((l) => l.href === "/admin/roles"));
  assert.ok(!sectionsFor("admin")[0].links.some((l) => l.href === "/admin/roles"));
});

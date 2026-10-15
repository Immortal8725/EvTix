import { test } from "node:test";
import assert from "node:assert/strict";
import { canUseTill, tillRefusal } from "../src/lib/door";

test("only supervisors use the door till", () => {
  assert.equal(canUseTill("supervisor"), true);
  assert.equal(canUseTill("SUPERVISOR"), true);
  for (const r of ["staff", "scanner", "buyer", "organizer", "admin", "", undefined, null]) assert.equal(canUseTill(r), false);
});

test("scanners and staff are told they can keep scanning", () => {
  assert.match(tillRefusal("scanner"), /supervisors only/);
  assert.match(tillRefusal("staff"), /keep scanning/);
  assert.match(tillRefusal("buyer"), /supervisor gate PIN/);
});

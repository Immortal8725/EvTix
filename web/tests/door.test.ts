import { test } from "node:test";
import assert from "node:assert/strict";
import { canUseTill, tillRefusal, updatedLabel } from "../src/lib/door";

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

test("scanner shows when its ticket list was last updated", () => {
  assert.equal(updatedLabel(0), "Ticket list not downloaded yet");
  const at = new Date(2026, 9, 29, 9, 5).getTime();
  assert.equal(updatedLabel(at, at + 1000), "Tickets updated just now");
  assert.equal(updatedLabel(at, at + 3600000), "Tickets updated 09:05");
});

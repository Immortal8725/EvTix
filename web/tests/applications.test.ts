import { test } from "node:test";
import assert from "node:assert/strict";
import { actionFor, Application, statusTone, stillAskable } from "../src/lib/applications";

const app = (role: string, status: Application["status"], extra: Partial<Application> = {}): Application => ({
  role,
  label: role,
  status,
  nextStep: "",
  canReapply: status === "declined",
  ...extra,
});

test("approved applications open the role's tools", () => {
  assert.deepEqual(actionFor(app("vendor", "approved")), { href: "/vendor", label: "Open vendor tools" });
  assert.equal(actionFor(app("crew", "approved"))?.href, "/jobs/profile");
});

test("declined organiser goes back to the form; other roles can ask again; pending has no action", () => {
  assert.equal(actionFor(app("organizer", "declined"))?.href, "/organizer/apply");
  assert.equal(actionFor(app("crew", "declined"))?.reask, true);
  assert.equal(actionFor(app("crew", "pending")), null);
});

test("only roles not held and not already open can be asked for", () => {
  assert.deepEqual(stillAskable([], ["buyer"]), ["organizer", "crew", "vendor"]);
  assert.deepEqual(stillAskable([app("crew", "pending"), app("vendor", "declined")], ["buyer"]), ["organizer"]);
  assert.deepEqual(stillAskable([], ["buyer", "organizer", "crew", "vendor"]), []);
});

test("status tones", () => {
  assert.equal(statusTone("approved"), "moss");
  assert.equal(statusTone("declined"), "danger");
  assert.equal(statusTone("pending"), "gold");
});

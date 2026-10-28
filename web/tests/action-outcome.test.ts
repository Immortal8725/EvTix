import { test } from "node:test";
import assert from "node:assert/strict";
import { buttonOutcome, OUTCOME_HOLD_MS, vibrationPattern } from "../src/lib/action-outcome";

test("gate button: let in is green with name and ticket type", () => {
  assert.deepEqual(buttonOutcome({ valid: true, severity: "green", firstName: "Thabo", ticketType: "VIP" }), { tone: "ok", label: "Let in ✓ Thabo · VIP" });
});

test("gate button: refusals are red with a short reason", () => {
  assert.deepEqual(buttonOutcome({ valid: false, severity: "red", message: "Invalid code: signature check failed" }), { tone: "bad", label: "✗ Wrong code" });
  assert.deepEqual(buttonOutcome({ valid: false, duplicate: true, severity: "yellow", message: "Already scanned" } as never), { tone: "warn", label: "⚠ Already in" });
  assert.deepEqual(buttonOutcome({ severity: "red", message: "Failed to fetch" }), { tone: "bad", label: "✗ No signal" });
  assert.equal(buttonOutcome(null).tone, "bad");
});

test("gate button: offline is amber and buzz patterns differ", () => {
  assert.deepEqual(buttonOutcome({ offline: true }), { tone: "warn", label: "Saved offline, will sync" });
  assert.deepEqual(vibrationPattern("ok"), [60]);
  assert.deepEqual(vibrationPattern("bad"), [90, 90, 90]);
  assert.equal(OUTCOME_HOLD_MS, 3000);
});

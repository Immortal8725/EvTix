import { test } from "node:test";
import assert from "node:assert/strict";
import { engineLabel, forecastBar, hubSlug, priceLabel, profileProblem } from "../src/lib/smart-campus";

test("profile checks mirror the server", () => {
  assert.equal(profileProblem({ kind: "church", instagram: "@wits_scf", whatsappUrl: "https://chat.whatsapp.com/x" }), null);
  assert.match(profileProblem({ kind: "cult" }) ?? "", /Pick/);
  assert.match(profileProblem({ kind: "society", website: "http://x" }) ?? "", /https/);
  assert.match(profileProblem({ kind: "society", whatsappUrl: "https://evil.example/x" }) ?? "", /WhatsApp/);
});

test("forecast bar never overflows", () => {
  assert.deepEqual(forecastBar({ sold: 50, capacity: 100, perDay: 5, projected: 80, outlook: "" }), { soldPct: 50, projectedPct: 30 });
  assert.deepEqual(forecastBar({ sold: 150, capacity: 100, perDay: 5, projected: 300, outlook: "" }), { soldPct: 100, projectedPct: 0 });
  assert.deepEqual(forecastBar({ sold: 1, capacity: 0, perDay: 1, projected: 2, outlook: "" }), { soldPct: 0, projectedPct: 0 });
});

test("labels", () => {
  assert.equal(priceLabel(0), "Free");
  assert.equal(priceLabel(null), "Free");
  assert.equal(priceLabel(149.5), "From R150");
  assert.equal(hubSlug(" Wits "), "wits");
  assert.match(engineLabel("rules"), /rules/);
  assert.match(engineLabel("llm:gpt"), /Check/);
});

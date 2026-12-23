import assert from "node:assert/strict";
import test from "node:test";
import { tickLabel, tickStateFor } from "../src/lib/chat-ticks.js";

test("optimistic sends show one tick, saved messages two muted ticks, read messages gold ticks", () => {
  assert.equal(tickStateFor({ pending: true }), "SENT");
  assert.equal(tickStateFor({ pending: true, tickState: "READ" }), "SENT");
  assert.equal(tickStateFor({ tickState: "DELIVERED" }), "DELIVERED");
  assert.equal(tickStateFor({ tickState: "READ" }), "READ");
  assert.equal(tickStateFor({ readAt: "2026-12-23T20:15:00Z" }), "READ");
  assert.equal(tickStateFor({ readAt: null }), "DELIVERED");
  assert.equal(tickStateFor({}), "DELIVERED");
});

test("tick labels describe each state", () => {
  assert.equal(tickLabel("SENT"), "Sending");
  assert.equal(tickLabel("DELIVERED"), "Delivered");
  assert.equal(tickLabel("READ"), "Read");
});

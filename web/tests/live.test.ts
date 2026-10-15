import { test } from "node:test";
import assert from "node:assert/strict";
import { liveSocketUrl } from "../src/lib/live";

test("no live hub configured means no socket (polling only)", () => {
  assert.equal(liveSocketUrl("/live/e1", ""), null);
  assert.equal(liveSocketUrl("/live/e1", undefined), null);
  assert.equal(liveSocketUrl("/live/e1", "   "), null);
});

test("absolute http(s) and ws(s) hubs become ws(s) URLs", () => {
  assert.equal(liveSocketUrl("/live/e1", "https://live.azantix.co.za/"), "wss://live.azantix.co.za/live/e1");
  assert.equal(liveSocketUrl("live/e1", "http://192.168.1.20:18083"), "ws://192.168.1.20:18083/live/e1");
  assert.equal(liveSocketUrl("/live/e1", "wss://hub.example.co.za"), "wss://hub.example.co.za/live/e1");
});

test("a relative path uses the page's own host", () => {
  assert.equal(liveSocketUrl("/live/e1", "/live-hub", "https://azantix.co.za"), "wss://azantix.co.za/live-hub/live/e1");
  assert.equal(liveSocketUrl("/live/e1", "/live-hub", ""), null);
});

test("nonsense config is ignored rather than guessed", () => {
  assert.equal(liveSocketUrl("/live/e1", "127.0.0.1:18083"), null);
  assert.equal(liveSocketUrl("/live/e1", "javascript:alert(1)"), null);
});

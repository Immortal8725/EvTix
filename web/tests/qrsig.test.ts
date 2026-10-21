import { test } from "node:test";
import assert from "node:assert/strict";
import { clockOffsetMs, hmacHex, liveCode, qrStep, rotatingQr, saCell, signatureCheck, ticketKey } from "../src/lib/qrsig";

test("matches RFC 4231 and the shared API/Gate VULA3 vector", () => {
  assert.equal(hmacHex("Jefe", "what do ya want for nothing?"), "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843");
  const ek = "2caf3e4cabbc72a982eb010ecb5d7c296781ee17e9b3d9116631446737273748";
  const t = "22222222-2222-4222-8222-222222222222";
  const e = "11111111-1111-4111-8111-111111111111";
  const tk = ticketKey(ek, t, "seed-abc");
  assert.equal(tk, "a6367d13eb796f096d5042adf5770e514ac161a1933066870a3e986836363026");
  assert.equal(rotatingQr(tk, t, e, 58000000), `VULA3.${t}|${e}|58000000.fe7c07324599fb02c17ee6107dec547b`);
});

test("live code changes every 30 seconds and counts down", () => {
  const now = Date.UTC(2026, 9, 24, 18, 0, 5);
  const a = liveCode("k", "t", "e", now);
  assert.equal(a.secondsLeft, 25);
  assert.equal(liveCode("k", "t", "e", now + 10_000).code, a.code);
  assert.notEqual(liveCode("k", "t", "e", now + 30_000).code, a.code);
  assert.equal(qrStep(now), Math.floor(now / 30000));
});

test("web gate refuses stale and forged codes offline", () => {
  const now = Date.UTC(2026, 9, 24, 18, 0, 0);
  const t = { ticketId: "t1", eventId: "e1", qrSeed: "s1", rotatingQr: true };
  const code = rotatingQr(ticketKey("ek", "t1", "s1"), "t1", "e1", qrStep(now));
  assert.equal(signatureCheck("ek", t, code, now).ok, true);
  assert.equal(signatureCheck("ek", t, code, now + 4 * 60_000).ok, false);
  assert.equal(signatureCheck("ek", { ...t, qrSeed: "new" }, code, now).ok, false);
});

test("clock offset and SA cellphone helpers", () => {
  assert.equal(clockOffsetMs("2026-10-24T18:00:10Z", Date.UTC(2026, 9, 24, 18, 0, 0)), 10_000);
  assert.equal(clockOffsetMs(undefined), 0);
  assert.equal(saCell("+27 82 111 1111"), "0821111111");
  assert.equal(saCell("12345"), "");
});

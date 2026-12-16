import { test } from "node:test";
import assert from "node:assert/strict";
import { dataSaverOn, readOwnedWallet, shouldAutoSync, walletFrom, walletStamp, type WalletTicket } from "../src/lib/reach";

test("data saver follows the person, then the phone's hint", () => {
  assert.equal(dataSaverOn("on", false), true);
  assert.equal(dataSaverOn("off", true), false);
  assert.equal(dataSaverOn(null, true), true);
  assert.equal(dataSaverOn(null, undefined), false);
});

const t = (id: string, start: string, status = "valid"): WalletTicket => ({ id, title: id, startDateTime: start, venueName: "", ticketType: "GA", bookingReference: id, status });

test("wallet keeps upcoming valid tickets, soonest first", () => {
  const now = Date.parse("2026-10-29T10:00:00Z");
  const w = walletFrom([t("b", "2026-11-05T18:00:00Z"), t("a", "2026-10-30T18:00:00Z"), t("old", "2026-10-01T18:00:00Z"), t("used", "2026-11-01T18:00:00Z", "used")], now);
  assert.deepEqual(w.map((x) => x.id), ["a", "b"]);
});

test("wallet stamp reads naturally", () => {
  assert.equal(walletStamp(0, 10_000), "Saved just now");
  assert.equal(walletStamp(0, 5 * 60000), "Saved 5 min ago");
  assert.equal(walletStamp(0, 3 * 3600_000), "Saved 3 h ago");
});

test("gate auto-sync only with a queue, a signal and a pause", () => {
  assert.equal(shouldAutoSync(3, true, 0, 60_000), true);
  assert.equal(shouldAutoSync(0, true, 0, 60_000), false);
  assert.equal(shouldAutoSync(3, false, 0, 60_000), false);
  assert.equal(shouldAutoSync(3, true, 50_000, 60_000), false);
});

import { friendsLine } from "../src/lib/reach";
test("friends going line", () => {
  assert.equal(friendsLine([]), "");
  assert.equal(friendsLine(["Thandi"]), "Thandi is going");
  assert.equal(friendsLine(["Thandi", "Sipho"]), "Thandi and Sipho are going");
  assert.equal(friendsLine(["Thandi", "Sipho", "Lerato"]), "Thandi, Sipho and 1 other you know are going");
});

test("offline ticket cache is scoped to the current account", () => {
  const isTicket = (v: unknown): v is { id: string } =>
    Boolean(v && typeof (v as { id?: unknown }).id === "string");
  const raw = JSON.stringify({ ownerId: "test-buyer", at: 111, tickets: [{ id: "demo-ticket" }, null] });
  assert.deepEqual(readOwnedWallet(raw, "test-buyer", isTicket), { at: 111, tickets: [{ id: "demo-ticket" }] });
  assert.equal(readOwnedWallet(raw, "other-buyer", isTicket), null);
  assert.equal(readOwnedWallet(raw, null, isTicket), null);
  assert.equal(readOwnedWallet("broken-json", "test-buyer", isTicket), null);
  assert.equal(readOwnedWallet(JSON.stringify({ at: 111, tickets: [{ id: "unscoped" }] }), "test-buyer", isTicket), null);
});

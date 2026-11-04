import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { makeCache, seal, open, DATA_NAME, KEY_NAME } from "../src/secureCache.js";

function fakes() {
  const secure = new Map();
  const disk = new Map();
  return {
    secure,
    disk,
    deps: {
      secure: { getItemAsync: async (k) => secure.get(k) ?? null, setItemAsync: async (k, v) => void secure.set(k, v), deleteItemAsync: async (k) => void secure.delete(k) },
      storage: { getItem: async (k) => disk.get(k) ?? null, setItem: async (k, v) => void disk.set(k, v), removeItem: async (k) => void disk.delete(k) },
      random: (n) => new Uint8Array(randomBytes(n)),
    },
  };
}

test("list is stored encrypted and reads back", async () => {
  const f = fakes();
  const c = makeCache(f.deps);
  await c.save("ev1", [{ id: "t1", holder: "Thandi Mokoena" }], "pubkey");
  const raw = f.disk.get(DATA_NAME("ev1"));
  assert.ok(raw.startsWith("v1."));
  assert.ok(!raw.includes("Thandi"));
  assert.deepEqual(await c.load("ev1"), { tickets: [{ id: "t1", holder: "Thandi Mokoena" }], eventKey: "pubkey" });
});

test("sign-out wipe removes key and data", async () => {
  const f = fakes();
  const c = makeCache(f.deps);
  await c.save("ev1", [{ id: "t1" }], "k");
  await c.wipe("ev1");
  assert.equal(f.disk.size, 0);
  assert.equal(f.secure.size, 0);
  assert.equal(await c.load("ev1"), null);
});

test("tampered ciphertext or wrong key gives no cache", async () => {
  const f = fakes();
  const c = makeCache(f.deps);
  await c.save("ev1", [{ id: "t1" }], "k");
  const raw = f.disk.get(DATA_NAME("ev1"));
  f.disk.set(DATA_NAME("ev1"), raw.slice(0, -4) + (raw.endsWith("AAAA") ? "BBBB" : "AAAA"));
  assert.equal(await c.load("ev1"), null);
  const key = new Uint8Array(randomBytes(32));
  const s = seal(key, "hello", new Uint8Array(randomBytes(12)));
  assert.equal(open(key, s), "hello");
  assert.throws(() => open(new Uint8Array(randomBytes(32)), s));
  assert.match(KEY_NAME("a/b c"), /^azantix_gate_key_abc$/);
});

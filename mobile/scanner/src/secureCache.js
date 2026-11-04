// Gate ticket list, encrypted at rest so a lost phone doesn't leak names and ticket ids.
// A random 256-bit key lives in the OS keystore (expo-secure-store); the list itself is AES-256-GCM ciphertext in
// AsyncStorage (SecureStore entries are too small for a full list). Sign-out deletes both, so nothing is left behind.
import { gcm } from "@noble/ciphers/aes";

export const KEY_NAME = (eventId) => `azantix_gate_key_${String(eventId).replace(/[^A-Za-z0-9._-]/g, "")}`;
export const DATA_NAME = (eventId) => `azantix.gate.tickets.${eventId}`;

const b64 = {
  enc: (u8) => {
    let s = "";
    for (const b of u8) s += String.fromCharCode(b);
    return globalThis.btoa(s);
  },
  dec: (s) => Uint8Array.from(globalThis.atob(s), (c) => c.charCodeAt(0)),
};

export function seal(key, plaintext, nonce) {
  const bytes = new TextEncoder().encode(plaintext);
  const ct = gcm(key, nonce).encrypt(bytes);
  return `v1.${b64.enc(nonce)}.${b64.enc(ct)}`;
}

export function open(key, sealed) {
  const [v, n, c] = String(sealed).split(".");
  if (v !== "v1" || !n || !c) throw new Error("Unknown cache format");
  return new TextDecoder().decode(gcm(key, b64.dec(n)).decrypt(b64.dec(c)));
}

/** deps: { secure: {getItemAsync,setItemAsync,deleteItemAsync}, storage: AsyncStorage-like, random: (n) => Uint8Array } */
export function makeCache(deps) {
  async function key(eventId, create) {
    const k = await deps.secure.getItemAsync(KEY_NAME(eventId));
    if (k) return b64.dec(k);
    if (!create) return null;
    const fresh = deps.random(32);
    await deps.secure.setItemAsync(KEY_NAME(eventId), b64.enc(fresh));
    return fresh;
  }
  return {
    async save(eventId, tickets, eventKey) {
      const k = await key(eventId, true);
      await deps.storage.setItem(DATA_NAME(eventId), seal(k, JSON.stringify({ tickets, eventKey }), deps.random(12)));
    },
    async load(eventId) {
      try {
        const k = await key(eventId, false);
        const s = await deps.storage.getItem(DATA_NAME(eventId));
        if (!k || !s) return null;
        return JSON.parse(open(k, s));
      } catch {
        return null; // tampered or key gone: treat as no cache
      }
    },
    async wipe(eventId) {
      await deps.storage.removeItem(DATA_NAME(eventId)).catch(() => {});
      await deps.secure.deleteItemAsync(KEY_NAME(eventId)).catch(() => {});
    },
  };
}

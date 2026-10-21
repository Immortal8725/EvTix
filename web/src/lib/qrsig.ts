/**
 * Rotating (VULA3) ticket codes and offline signature checks. Kept byte-for-byte compatible with the API
 * (QrKeys.java) and Azantix Gate (mobile/scanner/src/logic.js); all three pin the same test vector.
 */
const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];

function utf8(str: string): number[] {
  const out: number[] = [];
  for (const ch of String(str)) {
    const c = ch.codePointAt(0) ?? 0;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

function sha256(bytes: number[]): number[] {
  const h = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const m = bytes.slice();
  const bitLen = bytes.length * 8;
  m.push(0x80);
  while (m.length % 64 !== 56) m.push(0);
  for (let i = 7; i >= 0; i--) m.push(Math.floor(bitLen / 2 ** (8 * i)) & 255);
  const w: number[] = new Array(64);
  for (let o = 0; o < m.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = (m[o + 4 * i] << 24) | (m[o + 4 * i + 1] << 16) | (m[o + 4 * i + 2] << 8) | m[o + 4 * i + 3];
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [A, B, C, D, E, F, G, H] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = ((E >>> 6) | (E << 26)) ^ ((E >>> 11) | (E << 21)) ^ ((E >>> 25) | (E << 7));
      const t1 = (H + S1 + ((E & F) ^ (~E & G)) + K[i] + w[i]) | 0;
      const S0 = ((A >>> 2) | (A << 30)) ^ ((A >>> 13) | (A << 19)) ^ ((A >>> 22) | (A << 10));
      const t2 = (S0 + ((A & B) ^ (A & C) ^ (B & C))) | 0;
      H = G; G = F; F = E; E = (D + t1) | 0; D = C; C = B; B = A; A = (t1 + t2) | 0;
    }
    h[0] = (h[0] + A) | 0; h[1] = (h[1] + B) | 0; h[2] = (h[2] + C) | 0; h[3] = (h[3] + D) | 0;
    h[4] = (h[4] + E) | 0; h[5] = (h[5] + F) | 0; h[6] = (h[6] + G) | 0; h[7] = (h[7] + H) | 0;
  }
  const out: number[] = [];
  for (const x of h) out.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255);
  return out;
}

/** Hex HMAC-SHA256 with a UTF-8 string key, the same as the API's Util.hmacSha256. */
export function hmacHex(key: string, data: string): string {
  let k = utf8(key);
  if (k.length > 64) k = sha256(k);
  while (k.length < 64) k.push(0);
  const inner = sha256(k.map((b) => b ^ 0x36).concat(utf8(data)));
  const outer = sha256(k.map((b) => b ^ 0x5c).concat(inner));
  return outer.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const STEP_SECONDS = 30;
export const SKEW_STEPS = 2;

export function qrStep(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / 1000 / STEP_SECONDS);
}

/** Per-ticket rotating key: HMAC(eventKey, "ticket:<ticketId>|<seed>"). */
export function ticketKey(eventKey: string, ticketId: string, seed: string): string {
  return hmacHex(eventKey, `ticket:${String(ticketId).toLowerCase()}|${seed}`);
}

/** The VULA3 code a holder's phone shows for one 30-second step. */
export function rotatingQr(key: string, ticketId: string, eventId: string, step: number): string {
  const data = `${String(ticketId).toLowerCase()}|${String(eventId).toLowerCase()}|${step}`;
  return `VULA3.${data}.${hmacHex(key, data).slice(0, 32)}`;
}

function sameHex(x: string, y: string): boolean {
  const a = String(x || "").toLowerCase();
  const b = String(y || "").toLowerCase();
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Splits "VULA2.<a>|<b>|<c>|<d>.<sig>" or "VULA3.<a>|<b>|<step>.<sig>". */
export type ParsedQr = { version: string; fields: string[]; data: string; sig: string };

export function parseQr(qrData: string): ParsedQr | null {
  const s = String(qrData || "");
  const prefix = s.slice(0, 6);
  const dot = s.lastIndexOf(".");
  if (!/^VULA[123]\.$/.test(prefix) || dot < 7) return null;
  return { version: prefix.slice(0, 5), fields: s.slice(6, dot).split("|"), data: s.slice(6, dot), sig: s.slice(dot + 1) };
}

/**
 * Checks a code's signature with the event key the gate downloaded before doors (never the master key).
 * VULA2: HMAC(eventKey, "<ticketId>|<eventId>|<seed>|<window>"). VULA3: rotating, signed with the per-ticket key
 * and only good within a minute of this phone's clock. VULA1 (old master-key codes) cannot be checked offline.
 */
export type CachedTicket = { ticketId: string; eventId?: string; qrSeed: string; rotatingQr?: boolean };

export function signatureCheck(eventKey: string, t: CachedTicket, qrData: string, nowMs: number = Date.now()): { ok: boolean; reason?: string } {
  const p = parseQr(qrData);
  if (!p || !eventKey) return { ok: false, reason: "Cannot check this code offline" };
  if (p.version === "VULA3") {
    if (p.fields.length !== 3) return { ok: false, reason: "Invalid code" };
    const step = Number(p.fields[2]);
    if (!Number.isFinite(step) || Math.abs(step - qrStep(nowMs)) > SKEW_STEPS) return { ok: false, reason: "Expired code (screenshot?)" };
    const want = rotatingQr(ticketKey(eventKey, t.ticketId, t.qrSeed), t.ticketId, t.eventId || p.fields[1], step);
    return sameHex(want.slice(want.lastIndexOf(".") + 1), p.sig) ? { ok: true } : { ok: false, reason: "Invalid code" };
  }
  if (p.version === "VULA2") {
    if (p.fields.length !== 4) return { ok: false, reason: "Invalid code" };
    if (t.rotatingQr) return { ok: false, reason: "Old code or screenshot — open the ticket in the app" };
    const data = `${t.ticketId}|${t.eventId || p.fields[1]}|${t.qrSeed}|${p.fields[3]}`;
    return sameHex(hmacHex(eventKey, data), p.sig) ? { ok: true } : { ok: false, reason: "Invalid code" };
  }
  return { ok: false, reason: "Old code — ask the guest to refresh their ticket" };
}


/** The code to draw right now, plus seconds until it changes. */
export function liveCode(key: string, ticketId: string, eventId: string, nowMs: number = Date.now()): { code: string; secondsLeft: number } {
  const step = qrStep(nowMs);
  const next = (step + 1) * STEP_SECONDS * 1000;
  return { code: rotatingQr(key, ticketId, eventId, step), secondsLeft: Math.max(1, Math.ceil((next - nowMs) / 1000)) };
}

/** Phone clock minus server clock, so a phone that is a few minutes off still draws codes the gate accepts. */
export function clockOffsetMs(serverTime: string | undefined, nowMs: number = Date.now()): number {
  const t = serverTime ? Date.parse(serverTime) : NaN;
  return Number.isFinite(t) ? t - nowMs : 0;
}

/** SA cellphone in 0XXXXXXXXX form, or "" when it is not one. */
export function saCell(raw: string): string {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.startsWith("27") && d.length === 11) d = "0" + d.slice(2);
  return /^0[6-8]\d{8}$/.test(d) ? d : "";
}

// Pure helpers for the gate app. No React, no network: unit-tested with `node --test`.
// The API enforces every rule; these only shape the screens.

/** Roles that may open the door till in this app. The API also checks the role on every sale. */
export const TILL_ROLES = ["supervisor", "box_office"];

export function canUseTill(role) {
  return TILL_ROLES.includes(String(role || "").toLowerCase());
}

/** Upcoming and running events first (from 12 hours ago), then by start time; optional text search. */
export function pickableEvents(events, query = "", now = new Date()) {
  const q = query.trim().toLowerCase();
  const cutoff = now.getTime() - 12 * 3600 * 1000;
  return (events || [])
    .filter((e) => e && e.id && e.title)
    // Keep an event until 12 hours after it ENDS, so multi-day and late-running events stay pickable.
    .filter((e) => {
      if (isOngoingSeries(e, now)) return true;
      const last = e.endDateTime || e.startDateTime;
      return !last || new Date(last).getTime() >= cutoff;
    })
    .filter((e) => !q || [e.title, e.venueName, e.city].filter(Boolean).join(" ").toLowerCase().includes(q))
    .sort((a, b) => new Date(pickTime(a)) - new Date(pickTime(b)));
}

/** A recurring event with no end, or an end date not yet passed, stays pickable. */
export function isOngoingSeries(e, now = new Date()) {
  if (!e || !e.repeatRule || e.repeatRule === "none") return false;
  if (!e.repeatUntil) return true;
  return new Date(`${e.repeatUntil}T23:59:59+02:00`).getTime() >= now.getTime();
}

function pickTime(e) {
  return e.todaySession?.startsAt || e.startDateTime || 0;
}

/** Picker subtitle: today's session for a series, otherwise the event's own start. */
export function pickerWhen(e, fmt = whenLabel) {
  if (e?.todaySession) return `Today's session ${fmt(e.todaySession.startsAt)}`;
  if (isOngoingSeries(e)) return `Repeats ${e.repeatRule === "dates" ? "on set dates" : e.repeatRule} · no session today`;
  return fmt(e?.startDateTime);
}

// ---------- Attendance register (card, manual, offline queue) ----------

/** Card barcode or NFC UID → trimmed upper-case string; null if too short to be a card. */
export function cardValue(raw) {
  const v = String(raw || "").replace(/\s+/g, "").toUpperCase();
  return v.length >= 4 && v.length <= 64 ? v : null;
}

/** One offline register item. clientId lets the server and this phone dedupe replays. */
export function attendanceItem(kind, fields, at = new Date()) {
  const clientId = `${kind}-${at.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return { kind, clientId, at: at.toISOString(), ...fields };
}

/** Add to the queue unless the same card or student is already waiting (double taps while offline). */
export function enqueueAttendance(queue, item) {
  const key = (x) => (x.kind === "card" ? `c:${x.card}` : `m:${x.studentNumber || x.ticketId}`);
  if ((queue || []).some((x) => key(x) === key(item))) return queue;
  return [...(queue || []), item];
}



/** "Sat 24 Oct, 21:00" in the phone's locale and time zone. */
export function whenLabel(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = d.toLocaleDateString("en-ZA", { weekday: "short", day: "numeric", month: "short" });
  const time = d.toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day}, ${time}`;
}

/** R1 250 with a non-breaking thin grouping, South African style. */
export function rand(n) {
  const v = Number(n || 0);
  const whole = Math.round(v * 100) / 100;
  const [int, cents] = whole.toFixed(2).split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return cents === "00" ? `R${grouped}` : `R${grouped}.${cents}`;
}

export function tillTotal(price, qty) {
  const p = Number(price || 0);
  const q = Math.max(0, Math.floor(Number(qty || 0)));
  return Math.round(p * q * 100) / 100;
}

/** Client hint before we call the API (which re-checks everything). */
export function tillProblem({ ticketTypeId, quantity, tender, buyerName }) {
  if (!ticketTypeId) return "Choose a ticket type";
  const q = Number(quantity);
  if (!Number.isInteger(q) || q < 1 || q > 10) return "Sell 1 to 10 tickets at a time";
  if (tender !== "cash" && tender !== "card") return "Choose cash or card";
  if (!buyerName || buyerName.trim().length < 2) return "Add the guest name for the slip";
  return null;
}

/** The ticket id inside a signed QR payload ("v1.<ticketId>|...."), or "" when it does not look like one. */
export function ticketIdFromQr(data) {
  const parts = String(data || "").split(".");
  return (parts[1] || "").split("|")[0];
}

/** Map an API scan severity to a banner tone. */
export function tone(severity) {
  const s = String(severity || "").toLowerCase();
  if (s === "green" || s === "ok" || s === "valid") return "ok";
  if (s === "yellow" || s === "amber" || s === "warn") return "warn";
  if (s === "red" || s === "error" || s === "invalid") return "bad";
  return "info";
}

/** The mesh hub is optional. Only connect when the build was given an address for it. */
export function meshConfigured(liveUrl) {
  return typeof liveUrl === "string" && /^https?:\/\//.test(liveUrl.trim());
}

export const MODES = ["dark", "light", "sunlight"];

export function nextMode(mode) {
  const i = MODES.indexOf(mode);
  return MODES[(i + 1) % MODES.length];
}

// ---- Offline signature checks (no imports: runs the same in Metro, Node tests and the web) ----
const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];

function utf8(str) {
  const out = [];
  for (const ch of String(str)) {
    let c = ch.codePointAt(0);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

function sha256(bytes) {
  const h = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const m = bytes.slice();
  const bitLen = bytes.length * 8;
  m.push(0x80);
  while (m.length % 64 !== 56) m.push(0);
  for (let i = 7; i >= 0; i--) m.push(Math.floor(bitLen / 2 ** (8 * i)) & 255);
  const w = new Array(64);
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
  const out = [];
  for (const x of h) out.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255);
  return out;
}

/** Hex HMAC-SHA256 with a UTF-8 string key, the same as the API's Util.hmacSha256. */
export function hmacHex(key, data) {
  let k = utf8(key);
  if (k.length > 64) k = sha256(k);
  while (k.length < 64) k.push(0);
  const inner = sha256(k.map((b) => b ^ 0x36).concat(utf8(data)));
  const outer = sha256(k.map((b) => b ^ 0x5c).concat(inner));
  return outer.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const STEP_SECONDS = 30;
export const SKEW_STEPS = 2;

export function qrStep(nowMs = Date.now()) {
  return Math.floor(nowMs / 1000 / STEP_SECONDS);
}

/** Per-ticket rotating key: HMAC(eventKey, "ticket:<ticketId>|<seed>"). */
export function ticketKey(eventKey, ticketId, seed) {
  return hmacHex(eventKey, `ticket:${String(ticketId).toLowerCase()}|${seed}`);
}

/** The VULA3 code a holder's phone shows for one 30-second step. */
export function rotatingQr(key, ticketId, eventId, step) {
  const data = `${String(ticketId).toLowerCase()}|${String(eventId).toLowerCase()}|${step}`;
  return `VULA3.${data}.${hmacHex(key, data).slice(0, 32)}`;
}

function sameHex(a, b) {
  a = String(a || "").toLowerCase(); b = String(b || "").toLowerCase();
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Splits "VULA2.<a>|<b>|<c>|<d>.<sig>" or "VULA3.<a>|<b>|<step>.<sig>". */
export function parseQr(qrData) {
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
export function signatureCheck(eventKey, t, qrData, nowMs = Date.now()) {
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

/**
 * Offline check against the ticket list and event key downloaded before doors. Signatures are verified here,
 * so a typed-up or edited code is refused even with no signal. The server re-checks every offline admit when
 * the phone reconnects (first admit wins), and flags any ticket another gate let in first as a re-entry.
 */
export function offlineCheck(cacheTickets, qrData, admittedIds, now = Date.now(), eventKey = "") {
  const p = parseQr(qrData);
  const fields = p ? p.fields : [];
  const ticketId = fields[0] || "";
  if (!p) return { ok: false, tone: "bad", message: "Not an Azantix ticket", ticketId };
  const t = (cacheTickets || []).find((x) => String(x.ticketId) === ticketId);
  // Not in this phone's list: it may be a ticket the organiser added after the last download, so never refuse it here.
  if (!t) return { ok: false, tone: "warn", unknown: true, message: "Not on this phone's list yet. Tap Update tickets, or check with a supervisor", ticketId };
  if (fields[1] && t.eventId && String(t.eventId) !== fields[1]) return { ok: false, tone: "bad", message: "Wrong event", ticketId };
  if (t.status === "transferred") return { ok: false, tone: "bad", message: "This code was replaced after a transfer or resale", ticketId };
  if (p.version !== "VULA3" && t.qrSeed && fields[2] && t.qrSeed !== fields[2]) return { ok: false, tone: "bad", message: "Invalid code", ticketId };
  const sig = signatureCheck(eventKey, t, qrData, now);
  if (!sig.ok) return { ok: false, tone: "bad", message: sig.reason, ticketId };
  if (t.unsealsAt && new Date(t.unsealsAt).getTime() > now) return { ok: false, tone: "bad", message: "This ticket is still sealed", ticketId };
  if ((t.scanCount || 0) > 0 || (admittedIds && admittedIds.has(ticketId))) {
    return { ok: false, tone: "warn", message: "Already scanned", ticketId, firstName: t.firstName };
  }
  return { ok: true, tone: "ok", message: "Welcome in (offline)", ticketId, firstName: t.firstName, ticketType: t.ticketType };
}

/** Ticket ids another gate has already let in, from a fresh scan-cache download. */
export function admittedFromCache(cacheTickets) {
  return new Set((cacheTickets || []).filter((t) => (t.scanCount || 0) > 0).map((t) => String(t.ticketId)));
}

/** Short alert line for a server re-entry flag. */
export function reentryLine(r, fmt = (iso) => (iso ? new Date(iso).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit", hour12: false }) : "")) {
  const who = r.firstName || "Guest";
  const ref = r.bookingReference ? ` (${r.bookingReference})` : "";
  const first = [r.firstGate ? `gate ${r.firstGate}` : "another gate", fmt(r.firstAt)].filter(Boolean).join(" at ");
  const later = [r.laterGate ? `gate ${r.laterGate}` : "another gate", fmt(r.laterAt)].filter(Boolean).join(" at ");
  return `${who}${ref}: in at ${first}, again at ${later}`;
}

// ---- Phoneless access ----

export const CODE_ALPHABET = "346789ABCDEFGHJKMNPQRTUVWXY";

/** Shape what staff type into XXXX-XXXX as they go. Letters outside the alphabet are dropped. */
export function formatDoorCode(raw) {
  const clean = String(raw || "").toUpperCase().split("").filter((c) => CODE_ALPHABET.includes(c)).join("").slice(0, 8);
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}

export function doorCodeProblem(code) {
  const n = String(code || "").replace(/-/g, "");
  return n.length === 8 ? "" : "Door codes have 8 letters and numbers, like K7QM-4XTB.";
}

export function guestSearchProblem(q) {
  const s = String(q || "").trim();
  const digits = s.replace(/\D/g, "");
  if (digits && digits.length === s.replace(/[\s+]/g, "").length) {
    return digits.length === 4 || digits.length >= 9 ? "" : "Use the last 4 ID digits or the full phone number.";
  }
  return s.length >= 3 ? "" : "Type at least 3 letters of the name.";
}

export function isPrintedQr(data) {
  return String(data || "").startsWith("AZP1.");
}

export function luhnOk(digits) {
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

/** Camera barcode types for SA IDs: smart ID card back (PDF417) and green ID book (Code 39 / Code 128). */
export const ID_BARCODE_TYPES = ["pdf417", "code39", "code128"];

/**
 * Takes the 13-digit ID number from a scanned smart ID card or ID book barcode and throws the rest away.
 * Returns "" unless the number passes the Luhn check. Driver's licence barcodes are encrypted: not supported.
 */
export function idFromBarcode(raw) {
  const s = String(raw || "");
  for (const part of s.split(/[|^;\n\r]/)) {
    const d = part.trim();
    if (/^\d{13}$/.test(d) && luhnOk(d)) return d;
  }
  const m = s.match(/(?<!\d)\d{13}(?!\d)/g) || [];
  return m.find(luhnOk) || "";
}

// ---------- Action button feedback ----------

/** How long an action button shows its outcome before it resets. */
export const OUTCOME_HOLD_MS = 3000;

/**
 * What an admit or check button says once the server answers. ok is green "Let in ✓ name · type",
 * warn is amber (saved offline or already in), bad is red with a short reason.
 */
export function buttonOutcome(r) {
  if (!r) return { tone: "bad", label: "Something went wrong" };
  if (r.offline) return { tone: "warn", label: "Saved offline, will sync" };
  const tn = r.tone || tone(r.severity);
  const who = [r.firstName, r.ticketType, r.seatLabel ? (/^table /i.test(r.seatLabel) ? r.seatLabel : `Seat ${r.seatLabel}`) : null].filter(Boolean).join(" · ");
  if (tn === "ok") return { tone: "ok", label: `Let in ✓${who ? " " + who : ""}` };
  const msg = String(r.message || "");
  let label;
  if (/already|used|scanned/i.test(msg)) label = "Already in";
  else if (/code/i.test(msg) && /wrong|invalid|incorrect|not found|unknown|match/i.test(msg)) label = "Wrong code";
  else if (/locked|too many/i.test(msg)) label = "Locked, try later";
  else if (/no signal|network|offline/i.test(msg)) label = "No signal";
  else label = msg.length > 0 && msg.length <= 28 ? msg : tn === "warn" ? "Check with supervisor" : "Not let in";
  return { tone: tn === "warn" ? "warn" : "bad", label: `${tn === "warn" ? "⚠" : "✗"} ${label}` };
}

/** Vibration pattern (ms) for an outcome: one short buzz for let in, two for refused, a long one for offline. */
export function vibrationPattern(t) {
  if (t === "ok") return [0, 60];
  if (t === "warn") return [0, 250];
  return [0, 90, 90, 90];
}

// ---------- Scan hold and ticket-list sync ----------

/** How often the gate re-downloads the ticket list while online. */
export const SYNC_MS = 30000;

/** The camera reads a code only when nothing is in flight and no result is waiting for "Scan next". */
export function canScan(state) {
  return !!state && !state.busy && !state.held;
}

/** "Tickets updated 14:05" (or "just now"), or a prompt when the list has never downloaded. */
export function lastUpdatedLabel(at, now = Date.now()) {
  if (!at) return "Ticket list not downloaded yet";
  const ms = typeof at === "number" ? at : new Date(at).getTime();
  if (now - ms < 60000) return "Tickets updated just now";
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `Tickets updated ${hh}:${mm}`;
}

// ---- Cashless bar till (mirrors CashlessRules on the server) ----
export const OFFLINE_CHARGE_LIMIT = 300; // rand per charge while the till is offline
export const OFFLINE_TOTAL_LIMIT = 1000; // rand per wristband before the till syncs

/** Rand string like "45.50" -> cents, or NaN when it is not a valid amount. */
export function toCents(v) {
  const s = String(v ?? "").trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  return Math.round(Number(s) * 100);
}

/** Problem with an offline charge, or null. queued = charges not yet synced on this till. */
export function offlineChargeProblem(tag, cents, queued) {
  if (!tag) return "Tap or scan a wristband first";
  if (!(cents > 0)) return "Enter an amount";
  if (cents > OFFLINE_CHARGE_LIMIT * 100) return `Offline charges are limited to R${OFFLINE_CHARGE_LIMIT}`;
  const spent = (queued || []).filter((q) => q.tag === tag).reduce((s, q) => s + q.cents, 0);
  if (spent + cents > OFFLINE_TOTAL_LIMIT * 100) return "Offline limit reached for this wristband; sync the till";
  return null;
}

/** Stable reference so a retried offline charge is only ever taken once. */
export function clientRef(deviceId, now = Date.now(), rnd = Math.random()) {
  return `${String(deviceId || "till").slice(0, 20)}-${now.toString(36)}-${Math.floor(rnd * 1e8).toString(36)}`.slice(0, 64);
}

/** Network failures queue offline; anything the server answered (4xx) is a real refusal. */
export function isNetworkError(e) {
  return e?.offline === true;
}

// Pure helpers for the gate app. No React, no network: unit-tested with `node --test`.
// The API enforces every rule; these only shape the screens.

/** Roles that may open the door till in this app. The API also checks the role on every sale. */
export const TILL_ROLES = ["supervisor"];

export function canUseTill(role) {
  return TILL_ROLES.includes(String(role || "").toLowerCase());
}

/** Upcoming and running events first (from 12 hours ago), then by start time; optional text search. */
export function pickableEvents(events, query = "", now = new Date()) {
  const q = query.trim().toLowerCase();
  const cutoff = now.getTime() - 12 * 3600 * 1000;
  return (events || [])
    .filter((e) => e && e.id && e.title)
    .filter((e) => !e.startDateTime || new Date(e.startDateTime).getTime() >= cutoff)
    .filter((e) => !q || [e.title, e.venueName, e.city].filter(Boolean).join(" ").toLowerCase().includes(q))
    .sort((a, b) => new Date(a.startDateTime || 0) - new Date(b.startDateTime || 0));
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

/**
 * Offline check against the ticket list downloaded at sign-in. The server re-checks every offline admit
 * when the phone reconnects, and flags any ticket another gate let in first as a re-entry.
 * QR payload: "VULA2.<ticketId>|<eventId>|<seed>|...<.signature>".
 */
export function offlineCheck(cacheTickets, qrData, admittedIds, now = Date.now()) {
  const parts = String(qrData || "").split(".");
  const fields = parts.slice(1, -1).join(".").split("|");
  const ticketId = fields[0] || "";
  const t = (cacheTickets || []).find((x) => String(x.ticketId) === ticketId);
  if (!t) return { ok: false, tone: "bad", message: "Unknown ticket (offline)", ticketId };
  if (fields[1] && t.eventId && String(t.eventId) !== fields[1]) return { ok: false, tone: "bad", message: "Wrong event", ticketId };
  if (t.status === "transferred") return { ok: false, tone: "bad", message: "This code was replaced after resale", ticketId };
  if (t.qrSeed && fields[2] && t.qrSeed !== fields[2]) return { ok: false, tone: "bad", message: "Invalid code", ticketId };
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

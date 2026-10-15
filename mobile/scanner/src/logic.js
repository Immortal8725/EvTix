// Pure helpers for the gate app. No React, no network: unit-tested with `node --test`.
// The API enforces every rule; these only shape the screens.

/** Roles that may open the door till in this app. The API also checks the role on every sale. */
export const TILL_ROLES = ["supervisor", "staff"];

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

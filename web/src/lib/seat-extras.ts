/** Hall shapes, painted prices and seat tags, kept free of React so they can be tested. */

export type SectionShape = "rows" | "curved";
export type ShapeLayout = { shape?: string; curve?: number; angle?: number; mirror?: boolean };

const clampN = (n: unknown, lo: number, hi: number, d: number) => {
  const v = Number(n);
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d;
};

/** Clean shape fields for the API: curve 0–100 (only when curved), angle -45 to 45 degrees, mirror on or off. */
export function cleanShape(l: ShapeLayout = {}) {
  const shape: SectionShape = l.shape === "curved" ? "curved" : "rows";
  return { shape, curve: shape === "curved" ? clampN(l.curve, 0, 100, 40) : 0, angle: clampN(l.angle, -45, 45, 0), mirror: !!l.mirror };
}

/** How far (px) to drop a seat so a curved row bows towards the stage: the ends sit lower than the middle. */
export function seatLift(curve: number, index: number, count: number, cell = 32) {
  if (!curve || count < 3) return 0;
  const t = (index - (count - 1) / 2) / ((count - 1) / 2); // -1 … 1
  return Math.round(t * t * (curve / 100) * cell * 1.5);
}

/** CSS transform for a whole section: turned by its angle, flipped left-to-right when mirrored. */
export function sectionTransform(l: ShapeLayout = {}) {
  const s = cleanShape(l);
  const parts: string[] = [];
  if (s.angle) parts.push(`rotate(${s.angle}deg)`);
  if (s.mirror) parts.push("scaleX(-1)");
  return parts.join(" ") || undefined;
}

/** Mirrored sections are flipped, so flip seat numbers back to read normally. */
export const labelTransform = (l: ShapeLayout = {}) => (l.mirror ? "scaleX(-1)" : undefined);

export type PricedSeat = { id: string; price?: number | null };
/** A painted seat price wins over the section price. */
export const priceOf = (seat: PricedSeat, sectionPrice: number) => (seat.price != null && Number.isFinite(Number(seat.price)) ? Number(seat.price) : Number(sectionPrice) || 0);

export const SEAT_ACTIONS = [
  { value: "hold", label: "Hold (sponsors, guests)" },
  { value: "block", label: "Block (broken, no view)" },
  { value: "release", label: "Release for sale" },
  { value: "wheelchair", label: "Mark wheelchair space" },
  { value: "companion", label: "Mark companion seat" },
  { value: "untag", label: "Clear wheelchair or companion" },
  { value: "price", label: "Paint a price" },
  { value: "unprice", label: "Back to the section price" },
] as const;
export type SeatAction = (typeof SEAT_ACTIONS)[number]["value"];

/** Body for PUT /events/{id}/seats/attributes, or a plain-words problem. */
export function attributesBody(seatIds: string[], action: SeatAction, price: string, note = ""): { body?: Record<string, unknown>; problem?: string } {
  if (!seatIds.length) return { problem: "Tap the seats to change first" };
  if (action === "price") {
    const p = Number(price);
    if (price.trim() === "" || !Number.isFinite(p) || p < 0) return { problem: "Give a price of R0 or more" };
    return { body: { seatIds, action, price: p } };
  }
  return { body: { seatIds, action, ...(note.trim() && (action === "hold" || action === "block") ? { note: note.trim().slice(0, 80) } : {}) } };
}

/** Seat as the buyer sees it: free, taken (sold or held by someone) or unavailable (organiser hold or block). */
export function seatState(status: string): "free" | "taken" | "unavailable" {
  if (status === "available") return "free";
  if (status === "unavailable" || status === "reserved" || status === "blocked") return "unavailable";
  return "taken";
}

/** Path for the server's best-available pick. */
export function bestPath(eventId: string, count: number, section?: string, wheelchair = false) {
  const q = new URLSearchParams({ count: String(Math.max(1, Math.min(10, Math.round(count) || 1))) });
  if (section) q.set("section", section);
  if (wheelchair) q.set("wheelchair", "true");
  return `/api/v1/events/${eventId}/seats/best?${q}`;
}

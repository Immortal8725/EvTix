/** Sales on a ticket type: display helpers shared by the event page, checkout and the organiser's sale form. */
export type SaleTicket = { price: number | string; onSale?: boolean; wasPrice?: number | string; saleEndsAt?: string; saleLeft?: number };

export function isOnSale(t: SaleTicket) {
  return !!t.onSale && t.wasPrice != null && Number(t.wasPrice) > Number(t.price);
}

/** "28% off" (rounded down, so we never overstate). */
export function percentOff(t: SaleTicket) {
  if (!isOnSale(t)) return 0;
  return Math.floor(((Number(t.wasPrice) - Number(t.price)) / Number(t.wasPrice)) * 100);
}

/** "Sale ends Fri 18:00" in South African time. */
export function saleEndsLabel(iso?: string, now = new Date()) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const hours = (d.getTime() - now.getTime()) / 3_600_000;
  const opts: Intl.DateTimeFormatOptions = { timeZone: "Africa/Johannesburg", hour: "2-digit", minute: "2-digit", hour12: false };
  const time = d.toLocaleTimeString("en-ZA", opts);
  if (hours < 24 && d.toLocaleDateString("en-ZA", { timeZone: "Africa/Johannesburg" }) === now.toLocaleDateString("en-ZA", { timeZone: "Africa/Johannesburg" })) {
    return `Sale ends today ${time}`;
  }
  const day = d.toLocaleDateString("en-ZA", { timeZone: "Africa/Johannesburg", weekday: "short", day: "numeric", month: "short" }).replace(",", "");
  return `Sale ends ${day} ${time}`;
}

export type SaleForm = { discountType: "percent" | "fixed"; value: string; startsAt: string; endsAt: string; cap: string };

/** The sale price an organiser will get, or null while the form is incomplete. */
export function previewPrice(base: number, f: Pick<SaleForm, "discountType" | "value">) {
  const v = Number(f.value);
  if (!f.value.trim() || Number.isNaN(v) || v <= 0) return null;
  const off = f.discountType === "percent" ? (base * v) / 100 : v;
  return Math.max(0, Math.round((base - off) * 100) / 100);
}

/** Problems with a sale form, in plain words, before it goes to the server (which checks again). */
export function saleProblems(base: number, f: SaleForm, now = new Date()): string[] {
  const out: string[] = [];
  const v = Number(f.value);
  if (!f.value.trim() || Number.isNaN(v) || v <= 0) out.push("Enter how much to take off");
  else if (f.discountType === "percent" && v > 90) out.push("A sale can take at most 90% off");
  else if (f.discountType === "fixed" && v >= base) out.push("R off must be less than the ticket price");
  const end = new Date(f.endsAt);
  const start = f.startsAt ? new Date(f.startsAt) : now;
  if (!f.endsAt || Number.isNaN(end.getTime())) out.push("Choose when the sale ends");
  else if (end <= now) out.push("The end time has already passed");
  else if (end <= start) out.push("The sale must end after it starts");
  if (f.cap.trim() && (!Number.isInteger(Number(f.cap)) || Number(f.cap) < 1)) out.push("The limit must be a whole number of tickets");
  return out;
}

export function salePayload(f: SaleForm) {
  return {
    discountType: f.discountType,
    value: Number(f.value),
    ...(f.startsAt ? { startsAt: new Date(f.startsAt).toISOString() } : {}),
    endsAt: new Date(f.endsAt).toISOString(),
    ...(f.cap.trim() ? { cap: Number(f.cap) } : {}),
  };
}

/** Same-day payout maths, mirrored from the API's SameDayRules so the form can preview fees. The server re-checks everything. */
export const INSTANT_PCT = 1.5;
export const INSTANT_MIN_FEE = 5;
export const MIN_PAYOUT = 50;
export type Speed = "daily" | "instant";

const cents = (n: number) => Math.round(n * 100) / 100;

export function available(owed: number, reservePct: number): number {
  if (!(owed > 0)) return 0;
  return Math.floor(owed * (100 - reservePct)) / 100;
}

export function fee(speed: Speed, amount: number): number {
  if (speed !== "instant") return 0;
  return cents(Math.max(INSTANT_MIN_FEE, (amount * INSTANT_PCT) / 100));
}

export function preview(speed: Speed, amount: number, avail: number, bankVerified: boolean) {
  if (!bankVerified) return { ok: false, message: "Verify your bank details first" };
  if (!(amount >= MIN_PAYOUT)) return { ok: false, message: `The minimum is R${MIN_PAYOUT}` };
  if (amount > avail) return { ok: false, message: "That's more than you can take out right now" };
  const f = fee(speed, amount);
  return { ok: true, fee: f, net: cents(amount - f), message: speed === "instant" ? `R${f.toFixed(2)} fee, lands in minutes` : "No fee, lands by 16:00 on a weekday if asked before 14:00" };
}

/** One key per click, so a double tap never pays twice. */
export function idempotencyKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

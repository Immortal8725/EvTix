// Cashless, dynamic pricing and ticket insurance helpers (kept pure so they can be tested).

/** Rand string from cents, e.g. 12550 -> "R125.50". */
export function randFromCents(cents: number): string {
  return `R${(cents / 100).toFixed(2)}`;
}

/** Buyer-facing note beside a demand-priced ticket. The price is locked once tickets are reserved. */
export function priceNote(base: number, now: number, dynamic: boolean): string {
  if (!dynamic || base === now) return "";
  return now > base
    ? `Price up with demand (was R${Math.round(base)}). Locked once you reserve.`
    : `Price down for now (usually R${Math.round(base)}). Locked once you reserve.`;
}

/** Client mirror of the server rule: 7% of the order, at least R10, rounded up to the rand. */
export function premium(total: number): number {
  return Math.max(10, Math.ceil(total * 0.07));
}

export const CLAIM_REASONS: { id: string; label: string }[] = [
  { id: "illness", label: "Illness" },
  { id: "injury", label: "Injury" },
  { id: "family_emergency", label: "Family emergency" },
  { id: "transport", label: "Transport let me down" },
  { id: "weather", label: "Severe weather" },
  { id: "other", label: "Something else" },
];

/** Client check that mirrors the server: floor at or below the set price, ceiling at or above it. */
export function pricingProblem(base: number, min: number | null, max: number | null): string | null {
  if (min == null || max == null || Number.isNaN(min) || Number.isNaN(max)) return "Set both a lowest and a highest price.";
  if (min < 0 || max <= 0) return "Prices must be more than R0.";
  if (min > base) return "The lowest price can't be above the set price.";
  if (max < base) return "The highest price can't be below the set price.";
  return null;
}

/** Money held in wallets that still has to be spent or refunded. */
export function cashlessOutstanding(s: { topupCents: number; chargeCents: number; refundCents: number }): number {
  return Math.max(0, Number(s.topupCents) - Number(s.chargeCents) - Number(s.refundCents));
}

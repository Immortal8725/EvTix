// All-in pricing: what a buyer really pays for one ticket, fee included, so there are no surprises at checkout.
// Mirrors the server fee rule (3% of the ticket price plus R3.50 per ticket). The server total is still the one charged.
export const FEE_PERCENT = 0.03;
export const FEE_FIXED = 3.5;

export function feeFor(price: number, quantity = 1, absorbed = false): number {
  const p = Number(price) || 0;
  if (absorbed || p <= 0 || quantity <= 0) return 0;
  return round(p * quantity * FEE_PERCENT + FEE_FIXED * quantity);
}

export function allInPrice(price: number, absorbed = false): number {
  return round((Number(price) || 0) + feeFor(price, 1, absorbed));
}

/** Short label under a ticket price, or null when the shown price is already all-in. */
export function allInLabel(price: number, absorbed: boolean, fmt: (n: number) => string): string | null {
  const p = Number(price) || 0;
  if (p <= 0) return null;
  if (absorbed) return "All-in price, no booking fee";
  return `${fmt(allInPrice(p))} all-in (incl. ${fmt(feeFor(p))} fee)`;
}

function round(n: number) {
  return Math.round(n * 100) / 100;
}

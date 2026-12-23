export function zar(amount: number) {
  return new Intl.NumberFormat("en-ZA", {
    style: "currency",
    currency: "ZAR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export type MarginPaidBy = "organiser" | "crew" | "split";

export function crewSplit(rate: number, percent: number, paidBy: MarginPaidBy) {
  const margin = Math.round((rate * percent) / 100);
  if (paidBy === "organiser") {
    return { crew: rate, organiser: rate + margin, margin };
  }
  if (paidBy === "crew") {
    return { crew: Math.max(0, rate - margin), organiser: rate, margin };
  }
  const half = Math.round(margin / 2);
  return { crew: rate - half, organiser: rate + half, margin };
}

export function ticketTotal(price: number, feePercent: number) {
  if (price <= 0) return { price: 0, fee: 0, total: 0 };
  const fee = Math.round((price * feePercent) / 100);
  return { price, fee, total: price + fee };
}

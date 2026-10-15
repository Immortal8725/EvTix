export type AffiliateEvent = { id: string; title: string; slug: string; startDateTime: string; orders: number; tickets: number; earned: number };
export type AffiliatePayout = { id: string; amount: number; status: string; reason?: string; bankReference?: string; requestedAt: string; paidAt?: string };
export type AffiliateBank = { status: string; note?: string; bankName?: string; accountType?: string; holder?: string; account?: string };
export type AffiliateDash = {
  code: string;
  status: string;
  sharePct: number;
  clicks: number;
  minPayout: number;
  orders: number;
  tickets: number;
  pending: number;
  available: number;
  inPayout: number;
  paid: number;
  events: AffiliateEvent[];
  payouts: AffiliatePayout[];
  bank: AffiliateBank;
};

export const BANKS = ["Absa", "African Bank", "Bidvest Bank", "Capitec", "Capitec Business", "Discovery Bank", "FNB", "Investec", "Nedbank", "Old Mutual", "Standard Bank", "TymeBank"];

export function affiliateLink(site: string, code: string, slug?: string): string {
  const base = site.replace(/\/+$/, "");
  return slug ? `${base}/events/${slug}?ref=${encodeURIComponent(code)}` : `${base}/?ref=${encodeURIComponent(code)}`;
}

/** Orders per 100 visits, one decimal, or "–" when there are no visits yet. */
export function conversion(orders: number, clicks: number): string {
  if (!clicks) return "–";
  return `${Math.round((orders / clicks) * 1000) / 10}%`;
}

export function payoutBlocker(d: Pick<AffiliateDash, "available" | "minPayout" | "bank" | "status" | "inPayout">): string | null {
  if (d.status !== "active") return "Your affiliate account is paused.";
  if (d.inPayout > 0) return "A payout is already on its way.";
  if (d.bank.status !== "verified") {
    return d.bank.status === "pending_check" ? "We're checking your bank account." : "Add your bank account first.";
  }
  if (Number(d.available) < Number(d.minPayout)) return `Payouts open once R${Number(d.minPayout).toFixed(0)} is available.`;
  return null;
}

export const PAYOUT_TEXT: Record<string, string> = {
  requested: "Requested",
  approved: "Approved",
  held: "On hold",
  paid: "Paid",
  rejected: "Rejected",
};

export const BANK_TEXT: Record<string, string> = {
  missing: "Not added",
  pending_check: "Being checked",
  verified: "Verified",
  rejected: "Rejected",
};

export function rand(n: number | string | undefined): string {
  const v = Number(n || 0);
  const sign = v < 0 ? "−" : "";
  return `${sign}R${Math.abs(v).toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** The API stores bank names in lower case; show them the way the bank writes them. */
export function bankLabel(name?: string | null): string {
  if (!name) return "";
  return BANKS.find((b) => b.toLowerCase() === name.toLowerCase()) ?? name;
}

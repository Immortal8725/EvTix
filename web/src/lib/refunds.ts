/** Refund guarantee and payout statement helpers (pure, tested). */

export type RefundStep = { label: string; done: boolean; at?: string | null };
export type Refund = {
  id: string;
  orderId: string;
  event: string;
  kind: string;
  status: string;
  amount: number;
  credit: number;
  expectedBy?: string | null;
  paidAt?: string | null;
  reason?: string;
  timeline: RefundStep[];
};
export type Offer = { orderId: string; event: string; newStart: string; refundUntil: string; amount: number };

export const KIND: Record<string, string> = {
  event_cancelled: "Event cancelled",
  event_postponed: "Event moved, you chose a refund",
  request: "Refund you asked for",
};

export const STATUS: Record<string, string> = { pending: "Waiting", approved: "On its way", paid: "Paid", rejected: "Declined" };

export function daysLeft(iso: string | null | undefined, now: number = Date.now()): number {
  if (!iso) return 0;
  return Math.max(0, Math.ceil((Date.parse(iso) - now) / 86_400_000));
}

/** Problems with an organiser's postpone form, or [] when it can be sent. */
export function postponeProblems(newStart: string, reason: string, now: number = Date.now()): string[] {
  const out: string[] = [];
  const t = Date.parse(newStart);
  if (!newStart || Number.isNaN(t)) out.push("Pick the new date and time");
  else if (t <= now) out.push("The new date must be in the future");
  if (!reason.trim()) out.push("Tell explorers why it moved");
  return out;
}

export type StatementRow = {
  eventId: string;
  title: string;
  startDateTime?: string;
  status: string;
  ticketsSold: number;
  gross: number;
  fees: number;
  refunds: number;
  net: number;
  paid: number;
  upcoming: number;
  reserve: number;
  held: number;
  nextPayoutAt?: string | null;
};

function cell(v: unknown): string {
  let t = v == null ? "" : String(v);
  if (t && "=+-@".includes(t[0]) && !/^-?[0-9.]+$/.test(t)) t = "'" + t;
  return `"${t.replace(/"/g, '""')}"`;
}

export function statementCsv(rows: StatementRow[]): string {
  const head = "event,start,status,tickets_sold,gross,refunds,net,fees_paid_by_buyers,paid_out,upcoming,reserve,held,next_payout";
  const lines = rows.map((r) =>
    [r.title, r.startDateTime, r.status, r.ticketsSold, r.gross, r.refunds, r.net, r.fees, r.paid, r.upcoming, r.reserve, r.held, r.nextPayoutAt]
      .map(cell)
      .join(","),
  );
  return [head, ...lines].join("\n") + "\n";
}

/** Plain-words summary of the server's CPA refund quote (bands from PhaseMath.cpaRefund). */
export type CpaQuote = { band: string; cash: number; credit: number };
export const REFUND_REASONS = ["I can't make it any more", "The date or venue changed", "I bought by mistake", "Something else"];
export function refundSummary(q: CpaQuote | undefined, fmt: (n: number) => string): { allowed: boolean; text: string } {
  if (!q) return { allowed: true, text: "We'll work out your refund under the refund rules." };
  switch (q.band) {
    case "full_cash":
      return { allowed: true, text: `More than 2 days before doors: ${fmt(Number(q.cash))} back to you in full.` };
    case "half_credit":
      return { allowed: true, text: `1 to 2 days before doors: ${fmt(Number(q.cash))} back in money and ${fmt(Number(q.credit))} as Azantix credit.` };
    case "credit_only":
      return { allowed: true, text: `Less than 1 day before doors: ${fmt(Number(q.credit))} as Azantix credit, no money back.` };
    default:
      return { allowed: false, text: "Doors have opened, so this order can no longer be refunded. You can still resell at face value." };
  }
}

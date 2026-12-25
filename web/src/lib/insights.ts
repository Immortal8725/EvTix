/** Live report helpers, free of React so they can be tested. */

export type Bucket = { gate: string; at: string; admitted: number; duplicates: number; rejected: number };
export type Device = { deviceId: string; gate: string; queued: number; online: boolean; lastSeenAt: string; lastSyncedAt: string | null; staffPhone: string };

/** Per-gate series of admitted scans over the same time slots, for a small multi-line chart. */
export function gateSeries(buckets: Bucket[]) {
  const slots = [...new Set(buckets.map((b) => b.at))].sort();
  const gates = [...new Set(buckets.map((b) => b.gate))].sort();
  const max = Math.max(1, ...buckets.map((b) => Number(b.admitted)));
  return {
    slots,
    max,
    gates: gates.map((g) => ({
      gate: g,
      values: slots.map((s) => Number(buckets.find((b) => b.gate === g && b.at === s)?.admitted ?? 0)),
    })),
  };
}

export const WARNING_TEXT: Record<string, string> = {
  busy: "Queue building: scans are well above this gate's normal pace. Send help.",
  problem: "Many rejected tickets here. Check for wrong-event or fake tickets.",
  quiet: "This gate has stopped scanning. Check the phone or the crew.",
};

/** "12 s ago", "4 min ago", in plain words for the door team. */
export function ago(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return "never";
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}

/** Poll faster while the doors are busy and back off when nothing is happening, to keep the page light. */
export function pollMs(ratePerMin: number, hidden: boolean) {
  if (hidden) return 60_000;
  return ratePerMin > 0 ? 10_000 : 30_000;
}

/** Money view sums from the payout statement row. */
export function moneyLines(r: { gross?: number; fees?: number; refunds?: number; net?: number; paid?: number; upcoming?: number; reserve?: number; held?: number }) {
  const n = (v?: number) => Number(v ?? 0);
  return [
    { label: "Gross ticket sales", value: n(r.gross) },
    { label: "Refunds", value: -n(r.refunds) },
    { label: "Net to you", value: n(r.net) },
    { label: "Azantix fees (paid by explorers)", value: n(r.fees) },
    { label: "Paid out", value: n(r.paid) },
    { label: "Upcoming payouts", value: n(r.upcoming) },
    { label: "Reserve (released 48 h after the event)", value: n(r.reserve) },
    { label: "On hold", value: n(r.held) },
  ];
}

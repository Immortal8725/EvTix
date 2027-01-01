"use client";

import { useEffect, useMemo, useState } from "react";
import { api, getToken, zar } from "@/lib/api";
import { Button } from "@/components/ui";

type Report = {
  range: string;
  from: string;
  to: string;
  started: number;
  redirected: number;
  paid: number;
  abandoned: number;
  declined: number;
  conversionPct: number;
  abandonedPct: number;
  declinedPct: number;
  lostValue: number;
  funnel: { stage: string; count: number }[];
  declineReasons: { reason: string; count: number }[];
  channels: { channel: string; label: string; count: number }[];
  preferences: { id: string; label: string; count: number; pct: number }[];
  preferenceAnswers: number;
  payFastSignalPct: number;
  considerPayFast: boolean;
  events: { id: string; title: string }[];
  organisers: { id: string; name: string }[];
};

/** Clearly labelled demo figures for local screenshots only. Never shown unless ?demo=1 on localhost. */
const DEMO: Report = {
  range: "30d",
  from: "2026-12-03",
  to: "2027-01-01",
  started: 480,
  redirected: 402,
  paid: 311,
  abandoned: 118,
  declined: 51,
  conversionPct: 64.8,
  abandonedPct: 24.6,
  declinedPct: 10.6,
  lostValue: 41360,
  funnel: [
    { stage: "Started", count: 480 },
    { stage: "Sent to Paystack", count: 402 },
    { stage: "Paid", count: 311 },
  ],
  declineReasons: [
    { reason: "Insufficient funds", count: 19 },
    { reason: "Declined by bank", count: 12 },
    { reason: "Card expired", count: 8 },
    { reason: "Timed out", count: 7 },
    { reason: "Do not honour", count: 5 },
  ],
  channels: [
    { channel: "card", label: "Card", count: 188 },
    { channel: "bank_transfer", label: "Bank transfer / EFT", count: 61 },
    { channel: "capitec_pay", label: "Capitec Pay", count: 39 },
    { channel: "apple_pay", label: "Apple Pay", count: 15 },
    { channel: "google_pay", label: "Google Pay", count: 8 },
  ],
  preferences: [
    { id: "card", label: "Card", count: 22, pct: 24.4 },
    { id: "instant_eft", label: "Instant EFT", count: 14, pct: 15.6 },
    { id: "capitec_pay", label: "Capitec Pay", count: 12, pct: 13.3 },
    { id: "wallet", label: "Apple Pay / Google Pay", count: 6, pct: 6.7 },
    { id: "snapscan_zapper", label: "SnapScan / Zapper", count: 15, pct: 16.7 },
    { id: "pay_later", label: "Pay later (instalments)", count: 9, pct: 10.0 },
    { id: "cash_shop", label: "Cash at a shop", count: 8, pct: 8.9 },
    { id: "other", label: "Other", count: 4, pct: 4.4 },
  ],
  preferenceAnswers: 90,
  payFastSignalPct: 35.6,
  considerPayFast: true,
  events: [{ id: "demo-event", title: "Demo event" }],
  organisers: [{ id: "demo-org", name: "Demo organiser" }],
};

const RANGES = [
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "90d", label: "90 days" },
  { id: "custom", label: "Custom" },
];

function pct(n: number) {
  return n.toLocaleString("en-ZA", { maximumFractionDigits: 1 }) + "%";
}

export default function CheckoutReportPage() {
  const [range, setRange] = useState("30d");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [eventId, setEventId] = useState("");
  const [organiserId, setOrganiserId] = useState("");
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [demo, setDemo] = useState(false);
  const [loading, setLoading] = useState(true);

  const query = useMemo(() => {
    const q = new URLSearchParams({ range });
    if (range === "custom") {
      if (from) q.set("from", from);
      if (to) q.set("to", to);
    }
    if (eventId) q.set("eventId", eventId);
    if (organiserId) q.set("organiserId", organiserId);
    return q.toString();
  }, [range, from, to, eventId, organiserId]);

  useEffect(() => {
    const local = ["localhost", "127.0.0.1"].includes(window.location.hostname);
    if (local && new URLSearchParams(window.location.search).get("demo") === "1") {
      setDemo(true);
      setData(DEMO);
      setLoading(false);
      return;
    }
    setLoading(true);
    api<Report>("/api/v1/admin/checkout?" + query)
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [query]);

  async function exportCsv() {
    if (demo) return;
    const token = getToken();
    const res = await fetch("/api/v1/admin/checkout.csv?" + query, {
      headers: token ? { Authorization: "Bearer " + token } : {},
    });
    if (!res.ok) {
      setError("Could not export the CSV");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "azantix-checkout.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const empty = !!data && data.started === 0;
  const maxFunnel = Math.max(1, ...(data?.funnel.map((f) => f.count) ?? [1]));

  return (
    <div className="space-y-5" data-testid="checkout-report">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold">Checkout</p>
          <h2 className="font-display text-3xl">Checkout drop-off</h2>
          <p className="mt-1 text-sm text-paper/70">Where buyers stop between starting checkout and paying.</p>
        </div>
        <Button variant="ghost" onClick={exportCsv} disabled={demo || !data}>
          Export CSV
        </Button>
      </div>

      {demo && (
        <p role="note" data-testid="demo-banner" className="rounded-xl border border-gold/50 bg-gold/10 px-4 py-2 text-sm font-semibold text-gold">
          Demo data for screenshots. These figures are not real checkouts.
        </p>
      )}

      <div className="card flex flex-wrap items-end gap-3 p-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Date range">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={range === r.id}
              onClick={() => setRange(r.id)}
              className={
                "rounded-full px-3 py-1.5 text-sm font-semibold " +
                (range === r.id ? "bg-gold text-ink" : "bg-white/5 text-paper/75 hover:text-paper")
              }
            >
              {r.label}
            </button>
          ))}
        </div>
        {range === "custom" && (
          <>
            <label className="text-sm">
              From
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="ml-2 rounded-lg border border-line bg-transparent px-2 py-1" />
            </label>
            <label className="text-sm">
              To
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="ml-2 rounded-lg border border-line bg-transparent px-2 py-1" />
            </label>
          </>
        )}
        <label className="text-sm">
          Event
          <select value={eventId} onChange={(e) => setEventId(e.target.value)} className="ml-2 rounded-lg border border-line bg-transparent px-2 py-1">
            <option value="">All events</option>
            {data?.events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Organiser
          <select value={organiserId} onChange={(e) => setOrganiserId(e.target.value)} className="ml-2 rounded-lg border border-line bg-transparent px-2 py-1">
            <option value="">All organisers</option>
            {data?.organisers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}
      {loading && !data && <p className="text-sm text-paper/70">Loading checkout report…</p>}

      {empty && (
        <div className="card p-8 text-center" data-testid="checkout-empty">
          <p className="font-display text-2xl">No checkouts recorded yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-paper/70">
            Checkout tracking starts once the API is running with the new migration. Figures appear here as buyers start checkout.
          </p>
        </div>
      )}

      {data && !empty && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <Tile label="Checkouts started" value={data.started.toLocaleString("en-ZA")} />
            <Tile label="Paid" value={data.paid.toLocaleString("en-ZA")} positive />
            <Tile label="Conversion" value={pct(data.conversionPct)} positive />
            <Tile label="Abandoned" value={pct(data.abandonedPct)} />
            <Tile label="Declined" value={pct(data.declinedPct)} />
            <Tile label="Value lost (abandoned)" value={zar(Number(data.lostValue))} />
          </div>

          {data.considerPayFast && (
            <div className="rounded-2xl border border-gold/60 bg-gold/10 p-4" data-testid="payfast-callout">
              <p className="font-display text-xl text-gold">Consider adding PayFast as a second option</p>
              <p className="mt-1 text-sm text-paper/75">
                {pct(data.abandonedPct)} of checkouts were abandoned, and {pct(data.payFastSignalPct)} of answers asked for SnapScan / Zapper, pay later or cash at a shop.
              </p>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="card p-5">
              <h3 className="font-display text-2xl">Funnel</h3>
              <div className="mt-4 space-y-3">
                {data.funnel.map((f, i) => (
                  <div key={f.stage}>
                    <div className="flex justify-between text-sm">
                      <span>{f.stage}</span>
                      <span className="font-semibold">{f.count.toLocaleString("en-ZA")}</span>
                    </div>
                    <div className="mt-1 h-3 overflow-hidden rounded-full bg-white/10">
                      <div
                        className={"h-full rounded-full " + (i === 2 ? "bg-emerald-500" : "bg-paper/40")}
                        style={{ width: (f.count / maxFunnel) * 100 + "%" }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="card p-5">
              <h3 className="font-display text-2xl">Top decline reasons</h3>
              {data.declineReasons.length === 0 ? (
                <p className="mt-3 text-sm text-paper/70">No declines recorded in this period.</p>
              ) : (
                <ul className="mt-3 divide-y divide-line">
                  {data.declineReasons.map((r) => (
                    <li key={r.reason} className="flex justify-between gap-3 py-2 text-sm">
                      <span>{r.reason}</span>
                      <span className="font-semibold">{r.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card p-5">
              <h3 className="font-display text-2xl">Payment channels used</h3>
              <p className="text-xs text-paper/70">As reported by the payment provider for paid checkouts.</p>
              {data.channels.length === 0 ? (
                <p className="mt-3 text-sm text-paper/70">No payment channels reported yet.</p>
              ) : (
                <Bars rows={data.channels.map((c) => ({ label: c.label, count: c.count }))} positive />
              )}
            </section>

            <section className="card p-5">
              <h3 className="font-display text-2xl">How would you have liked to pay?</h3>
              <p className="text-xs text-paper/70">{data.preferenceAnswers} optional answers</p>
              {data.preferenceAnswers === 0 ? (
                <p className="mt-3 text-sm text-paper/70">No answers yet.</p>
              ) : (
                <Bars rows={data.preferences.map((p) => ({ label: p.label, count: p.count, pct: p.pct }))} />
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function Tile({ label, value, positive = false }: { label: string; value: string; positive?: boolean }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-paper/70">{label}</p>
      <p className={"mt-1 font-display text-3xl " + (positive ? "text-emerald-500" : "")}>{value}</p>
    </div>
  );
}

function Bars({ rows, positive = false }: { rows: { label: string; count: number; pct?: number }[]; positive?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="mt-3 space-y-2">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex justify-between text-sm">
            <span>{r.label}</span>
            <span className="font-semibold">
              {r.count}
              {r.pct !== undefined ? " · " + pct(r.pct) : ""}
            </span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
            <div className={"h-full rounded-full " + (positive ? "bg-emerald-500" : "bg-paper/40")} style={{ width: (r.count / max) * 100 + "%" }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

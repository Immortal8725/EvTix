"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar } from "@/lib/api";
import { Button } from "@/components/ui";
import { dayBars, featuredPrice, type Day } from "@/lib/growth";

type Report = { salesByDay: Day[]; sources: { source: string; orders: number; revenue: number }[]; buyers: number; repeatBuyers: number; repeatShare: number };

export default function ReportsPage() {
  const { id } = useParams<{ id: string }>();
  const [r, setR] = useState<Report | null>(null);
  const [err, setErr] = useState("");
  const [weeks, setWeeks] = useState(1);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!getToken()) return setErr("Log in as the organiser to see reports.");
    api<Report>(`/api/v1/organizer/events/${id}/reports`).then(setR).catch((e) => setErr((e as Error).message));
  }, [id]);

  async function feature() {
    setBusy(true);
    try {
      await api(`/api/v1/organizer/events/${id}/featured`, { method: "POST", body: JSON.stringify({ weeks }) });
      toast.success("Request sent. We'll send an invoice, and your event goes Featured once it's paid.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (err) return <p className="card p-5 text-sm">{err}</p>;
  if (!r) return <p className="text-sm text-paper/75">Loading reports…</p>;
  const bars = dayBars(r.salesByDay);
  const totalTickets = bars.reduce((n, b) => n + b.tickets, 0);
  const totalRevenue = bars.reduce((n, b) => n + b.revenue, 0);
  const sourceTotal = Math.max(1, ...r.sources.map((s) => Number(s.orders)));

  return (
    <div className="space-y-6">
      <div className="flex gap-4 text-sm"><Link href="/organizer" className="text-gold">← Dashboard</Link><Link href={`/organizer/events/${id}/insights`} className="text-gold">Live door, no-shows, crew and downloads →</Link></div>
      <h1 className="font-display text-3xl">Reports</h1>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Tickets sold" value={totalTickets.toLocaleString("en-ZA")} />
        <Stat label="Ticket sales" value={zar(totalRevenue)} />
        <Stat label="Repeat explorers" value={`${r.repeatBuyers} of ${r.buyers} (${r.repeatShare}%)`} />
      </div>
      <section className="card space-y-3 p-5">
        <h2 className="font-display text-xl">Sales over time</h2>
        {bars.length ? (
          <div className="flex h-40 items-end gap-[2px] overflow-x-auto" role="img" aria-label={`Tickets sold per day, ${bars.length} days`}>
            {bars.map((b) => (
              <div key={b.day} title={`${b.day}: ${b.tickets} tickets, ${zar(b.revenue)}`} className="min-w-[6px] flex-1 rounded-t bg-gold" style={{ height: `${Math.max(2, b.height)}%` }} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-paper/75">No paid orders yet.</p>
        )}
        <p className="text-xs text-paper/70">Days in South African time (SAST).</p>
      </section>
      <section className="card space-y-3 p-5">
        <h2 className="font-display text-xl">Where explorers came from</h2>
        <p className="text-sm text-paper/75">Add <code>?utm_source=instagram</code> to the links you share to see them here.</p>
        {r.sources.map((s) => (
          <div key={s.source} className="space-y-1">
            <div className="flex justify-between text-sm"><span>{s.source}</span><span>{s.orders} orders · {zar(Number(s.revenue))}</span></div>
            <div className="h-2 rounded bg-line/40"><div className="h-2 rounded bg-gold-2" style={{ width: `${(Number(s.orders) / sourceTotal) * 100}%` }} /></div>
          </div>
        ))}
      </section>
      <section className="card space-y-3 p-5">
        <h2 className="font-display text-xl">Get Featured</h2>
        <p className="text-sm text-paper/75">Featured events lead the home page carousel. The Trending row is free and is based on recent sales.</p>
        <label className="block text-sm">
          Weeks
          <select className="ml-2 rounded-xl border border-line bg-transparent p-2" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
            {Array.from({ length: 8 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <p className="text-sm">{zar(featuredPrice(weeks))}{weeks >= 4 ? " (20% off for 4 weeks or more)" : ""}</p>
        <Button disabled={busy} onClick={feature}>Ask to be Featured</Button>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs uppercase tracking-[0.2em] text-paper/70">{label}</p>
      <p className="mt-1 font-display text-2xl">{value}</p>
    </div>
  );
}

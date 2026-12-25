"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar } from "@/lib/api";
import { Button } from "@/components/ui";
import { ago, gateSeries, moneyLines, pollMs, WARNING_TEXT, type Bucket, type Device } from "@/lib/insights";

type Gate = { gate: string; admitted: number; duplicates: number; rejected: number; ratePerMin: number; warning: string | null };
type Door = { gates: Gate[]; buckets: Bucket[]; ratePerMin: number; devices: Device[] };
type Row = { ticketType?: string; title?: string; eventId?: string; sold: number; arrived: number; noShows: number; noShowRate: number };
type NoShows = { ticketTypes: Row[]; history: Row[]; sold: number; arrived: number; noShowRate: number };
type Crew = { staffId: string; phone: string; role: string; gate: string; scans: number; admitted: number; rejected: number; duplicates: number; activeMinutes: number; scansPerHour: number; rejectRate: number };
type Audit = { kind: string; rows: number; at: string; by: string };
type Statement = { events: Record<string, number>[] };

const COLOURS = ["#b8a6f0", "#f0d27a", "#7ad1c4", "#f09ab8", "#9ec2ff"];

export default function InsightsPage() {
  const { id } = useParams<{ id: string }>();
  const [door, setDoor] = useState<Door | null>(null);
  const [ns, setNs] = useState<NoShows | null>(null);
  const [crew, setCrew] = useState<Crew[]>([]);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [money, setMoney] = useState<Record<string, number> | null>(null);
  const [days, setDays] = useState(365);
  const [err, setErr] = useState("");
  const [full, setFull] = useState(false);

  const loadDoor = useCallback(() => api<Door>(`/api/v1/organizer/events/${id}/door`).then(setDoor), [id]);

  useEffect(() => {
    if (!getToken()) return setErr("Log in as the organiser to see live reports.");
    loadDoor().catch((e) => setErr((e as Error).message));
    api<NoShows>(`/api/v1/organizer/events/${id}/no-shows`).then(setNs).catch(() => {});
    api<Crew[]>(`/api/v1/organizer/events/${id}/crew-performance`).then(setCrew).catch(() => {});
    api<Audit[]>(`/api/v1/organizer/events/${id}/exports`).then(setAudit).catch(() => {});
    api<Statement>(`/api/v1/organizer/payouts/statement?eventId=${id}`).then((s) => setMoney(s.events?.[0] ?? null)).catch(() => {});
    api<{ days: number }>(`/api/v1/organizer/data-retention`).then((r) => setDays(r.days)).catch(() => {});
  }, [id, loadDoor]);

  // Light polling: every 10 s while scans are coming in, 30 s when quiet, 60 s when the tab is hidden.
  useEffect(() => {
    if (!door) return undefined;
    const t = setTimeout(() => loadDoor().catch(() => {}), pollMs(door.ratePerMin, document.hidden));
    return () => clearTimeout(t);
  }, [door, loadDoor]);

  async function download(kind: "sales" | "attendees") {
    try {
      const res = await fetch(`/api/v1/organizer/events/${id}/export?kind=${kind}&fullContacts=${full}`, { headers: { Authorization: `Bearer ${getToken()}` } });
      if (!res.ok) throw new Error("Could not download the file. Try again.");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `azantix-${kind}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      api<Audit[]>(`/api/v1/organizer/events/${id}/exports`).then(setAudit).catch(() => {});
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function saveDays() {
    try {
      const r = await api<{ days: number }>(`/api/v1/organizer/data-retention`, { method: "PUT", body: JSON.stringify({ days }) });
      setDays(r.days);
      toast.success("Saved");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (err) return <p className="card p-5 text-sm">{err}</p>;
  if (!door) return <p className="text-sm text-paper/75">Loading live reports…</p>;
  const series = gateSeries(door.buckets);

  return (
    <div className="space-y-6">
      <div className="flex gap-4 text-sm">
        <Link href={`/organizer/events/${id}/reports`} className="text-gold">← Reports</Link>
        <Link href={`/organizer/events/${id}/live`} className="text-gold">Live ops</Link>
        <Link href={`/organizer/events/${id}/origins`} className="text-gold">Where explorers come from</Link>
      </div>
      <h1 className="font-display text-3xl">Live door and reports</h1>

      <section className="card space-y-3 p-5" aria-live="polite">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-xl">At the door now</h2>
          <span className="text-sm">{door.ratePerMin} scans a minute</span>
        </div>
        {door.gates.filter((g) => g.warning).map((g) => (
          <p key={g.gate} className="rounded-xl border border-gold/60 bg-gold/10 p-3 text-sm">⚠ {g.gate}: {WARNING_TEXT[g.warning as string]}</p>
        ))}
        <div className="grid gap-3 sm:grid-cols-3">
          {door.gates.map((g) => (
            <div key={g.gate} className="rounded-xl border border-line p-3 text-sm">
              <p className="font-semibold">{g.gate}</p>
              <p>{g.admitted} in · {g.ratePerMin}/min</p>
              <p className="text-paper/75">{g.rejected} rejected · {g.duplicates} duplicates</p>
            </div>
          ))}
          {!door.gates.length && <p className="text-sm text-paper/75">No scans yet.</p>}
        </div>
        {series.slots.length > 1 && (
          <svg viewBox={`0 0 ${series.slots.length * 20} 100`} className="h-40 w-full" preserveAspectRatio="none" role="img" aria-label="Scans per gate, 5-minute steps">
            {series.gates.map((g, i) => (
              <polyline key={g.gate} fill="none" stroke={COLOURS[i % COLOURS.length]} strokeWidth="2"
                points={g.values.map((v, x) => `${x * 20 + 10},${100 - (v / series.max) * 95}`).join(" ")} />
            ))}
          </svg>
        )}
        <p className="text-xs text-paper/70">{series.gates.map((g, i) => <span key={g.gate} className="mr-3" style={{ color: COLOURS[i % COLOURS.length] }}>● {g.gate}</span>)} Times in SAST. Updates on its own.</p>
      </section>

      <section className="card space-y-2 p-5">
        <h2 className="font-display text-xl">Gate phones</h2>
        {door.devices.map((d) => (
          <div key={d.deviceId} className="flex justify-between text-sm">
            <span><span className={d.online ? "text-green-400" : "text-red-400"}>●</span> {d.gate} · {d.staffPhone || d.deviceId}</span>
            <span className="text-paper/75">synced {ago(d.lastSyncedAt)}{d.queued ? ` · ${d.queued} waiting to send` : ""}</span>
          </div>
        ))}
        {!door.devices.length && <p className="text-sm text-paper/75">No Gate phones have checked in yet.</p>}
      </section>

      {ns && (
        <section className="card space-y-2 p-5">
          <h2 className="font-display text-xl">No-shows</h2>
          <p className="text-sm">{ns.arrived} of {ns.sold} arrived · {ns.noShowRate}% no-show</p>
          <Table rows={ns.ticketTypes} name={(r) => r.ticketType ?? ""} />
          {ns.history.length > 0 && <><h3 className="pt-2 text-sm font-semibold">Your past events</h3><Table rows={ns.history} name={(r) => r.title ?? ""} /></>}
        </section>
      )}

      <section className="card space-y-2 p-5">
        <h2 className="font-display text-xl">Crew at the door</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-paper/70"><tr><th>Crew</th><th>Gate</th><th>Scans</th><th>Rejected</th><th>Active</th><th>Per hour</th></tr></thead>
            <tbody>
              {crew.map((c) => (
                <tr key={c.staffId}><td>{c.phone} ({c.role})</td><td>{c.gate}</td><td>{c.scans}</td><td>{c.rejected} ({c.rejectRate}%)</td><td>{c.activeMinutes} min</td><td>{c.scansPerHour}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {money && (
        <section className="card space-y-2 p-5">
          <h2 className="font-display text-xl">Money</h2>
          {moneyLines(money).map((l) => (
            <div key={l.label} className="flex justify-between text-sm"><span>{l.label}</span><span>{zar(l.value)}</span></div>
          ))}
          <Link href="/organizer/payouts/statement" className="text-sm text-gold">Full payout statement →</Link>
        </section>
      )}

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-xl">Downloads</h2>
        <p className="text-sm text-paper/75">CSV files open in Excel and Google Sheets. Every download is logged with who took it (POPIA).</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} />
          Include full phone numbers and emails (only if you need to contact attendees)
        </label>
        <div className="flex gap-2">
          <Button onClick={() => download("sales")}>Sales</Button>
          <Button onClick={() => download("attendees")}>Attendees</Button>
        </div>
        {audit.length > 0 && (
          <ul className="text-xs text-paper/75">
            {audit.map((a, i) => <li key={i}>{new Date(a.at).toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg" })} · {a.by.trim() || "Organiser"} · {a.kind} · {a.rows} rows</li>)}
          </ul>
        )}
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-xl">Keep door data for</h2>
        <p className="text-sm text-paper/75">Scan logs and Gate phone records are deleted this many days after each event ends. Sales records are kept for tax.</p>
        <div className="flex items-center gap-2">
          <input type="number" min={30} max={1825} value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-28 rounded-xl border border-line bg-transparent p-2 text-sm" aria-label="Days" />
          <span className="text-sm">days</span>
          <Button onClick={saveDays}>Save</Button>
        </div>
      </section>
    </div>
  );
}

function Table({ rows, name }: { rows: Row[]; name: (r: Row) => string }) {
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-paper/70"><tr><th></th><th>Sold</th><th>Arrived</th><th>No-show</th></tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}><td>{name(r)}</td><td>{r.sold}</td><td>{r.arrived}</td><td>{r.noShows} ({r.noShowRate}%)</td></tr>)}</tbody>
    </table>
  );
}

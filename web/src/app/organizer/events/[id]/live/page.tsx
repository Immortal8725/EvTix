"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { liveSocketUrl } from "@/lib/live";
import { api } from "@/lib/api";
import { Badge, Button, Field, Input } from "@/components/ui";

type Live = {
  title: string;
  scannedIn: number;
  sold: number;
  capacity: number;
  occupancyPercent?: number;
  recent: { id: string; result: string; gate: string; reason: string; at: string }[];
  staff: { id: string; phone: string; gate: string; role: string; scanCount: number }[];
  heatmap?: { name: string; x: number; y: number; scans: number }[];
  timeline?: { offsetMinutes: number; scans: number }[];
};

export default function LivePage() {
  const { id } = useParams<{ id: string }>();
  const [live, setLive] = useState<Live | null>(null);
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [gate, setGate] = useState("Main");

  async function load() {
    const d = await api<Live>(`/api/v1/organizer/events/${id}/live`);
    setLive(d);
  }

  useEffect(() => {
    load();
    const i = setInterval(load, 8000);
    let ws: WebSocket | null = null;
    const socketUrl = liveSocketUrl(`/live/${id}`);
    try {
      if (!socketUrl) throw new Error("no live hub configured; polling only");
      ws = new WebSocket(socketUrl);
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.live?.scannedIn != null) {
            setLive((cur) =>
              cur
                ? {
                    ...cur,
                    scannedIn: msg.live.scannedIn,
                    recent: (msg.live.recent || cur.recent).map((r: { at: string; gate: string; result: string }, idx: number) => ({
                      id: String(idx),
                      result: r.result,
                      gate: r.gate,
                      reason: "",
                      at: r.at,
                    })),
                  }
                : cur,
            );
          }
        } catch {
          /* ignore */
        }
      };
    } catch {
      /* polling fallback */
    }
    return () => {
      clearInterval(i);
      ws?.close();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per id; load/send only read state
  }, [id]);

  if (!live) return <p>Connecting to gate…</p>;

  const pct = live.sold ? Math.round((live.scannedIn / live.sold) * 100) : 0;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Live ops</p>
        <h1 className="font-display text-4xl">{live.title}</h1>
        <p className="mt-1 text-xs text-paper/50">Event ID for scanner: {id} · heat map from ClickHouse when the live-gate consumer is up, otherwise Postgres.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card p-5">
          <p className="text-xs text-paper/50">Scanned in</p>
          <p className="font-display text-5xl text-gold">{live.scannedIn}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs text-paper/50">Sold</p>
          <p className="font-display text-5xl">{live.sold}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs text-paper/50">Through the gate</p>
          <p className="font-display text-5xl">{pct}%</p>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="font-display text-2xl">Venue heat</h2>
          <p className="text-xs text-paper/50">Last 4 hours · brighter = more scans</p>
          <div className="relative mt-4 aspect-[4/3] overflow-hidden rounded-2xl border border-[var(--line)] bg-[color-mix(in_srgb,var(--ink)_70%,#2a1c10)]">
            <div className="absolute inset-6 rounded-xl border border-dashed border-gold/25" />
            <p className="absolute bottom-3 left-1/2 -translate-x-1/2 text-[10px] uppercase tracking-[0.2em] text-paper/40">Stage</p>
            {(live.heatmap || []).map((g) => {
              const size = 18 + Math.min(48, g.scans * 4);
              const glow = Math.min(0.85, 0.2 + g.scans / 12);
              return (
                <div
                  key={g.name}
                  className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
                  style={{ left: `${g.x}%`, top: `${g.y}%` }}
                >
                  <span
                    className="rounded-full bg-gold"
                    style={{
                      width: size,
                      height: size,
                      opacity: glow,
                      boxShadow: `0 0 ${12 + g.scans * 2}px rgba(228,185,59,0.7)`,
                    }}
                  />
                  <span className="mt-1 text-[10px] uppercase tracking-wide text-paper/70">
                    {g.name} · {g.scans}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="card p-5">
          <h2 className="font-display text-2xl">Flow</h2>
          <p className="text-xs text-paper/50">Scans per 15 minutes</p>
          <div className="mt-4 flex h-40 items-end gap-1">
            {(live.timeline || []).map((b) => {
              const max = Math.max(1, ...(live.timeline || []).map((t) => t.scans));
              return (
                <div key={b.offsetMinutes} className="flex flex-1 flex-col items-center justify-end">
                  <div
                    className="w-full rounded-t bg-gold/80"
                    style={{ height: `${Math.max(4, (b.scans / max) * 100)}%` }}
                    title={`${b.scans} scans`}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="card space-y-3 p-5">
        <h2 className="font-display text-2xl">Add scanner</h2>
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="Phone">
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label="PIN">
            <Input value={pin} onChange={(e) => setPin(e.target.value)} />
          </Field>
          <Field label="Gate">
            <Input value={gate} onChange={(e) => setGate(e.target.value)} />
          </Field>
          <Button
            className="self-end"
            onClick={async () => {
              try {
                await api(`/api/v1/organizer/events/${id}/staff`, {
                  method: "POST",
                  body: JSON.stringify({ phone, pin, gate, role: "scanner" }),
                });
                toast.success("Staff can scan");
                load();
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
          >
            Add
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {live.staff.map((s) => (
            <Badge key={s.id} tone="mute">
              {s.phone} · {s.gate} · {s.scanCount} scans
            </Badge>
          ))}
        </div>
      </div>
      <div className="card p-5">
        <h2 className="font-display text-2xl">Recent scans</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {live.recent.map((r) => (
            <li key={r.id} className="flex justify-between border-b border-[var(--line)] py-2">
              <span>
                {r.result} {r.reason && `· ${r.reason}`}
              </span>
              <span className="text-paper/45">{r.gate}</span>
            </li>
          ))}
          {!live.recent.length && <p className="text-paper/50">No scans yet.</p>}
        </ul>
      </div>
      <PricingBox eventId={id} />
    </div>
  );
}

function PricingBox({ eventId }: { eventId: string }) {
  const [rows, setRows] = useState<{ id: string; name: string; price: number; suggested: number; demand: number }[]>([]);
  useEffect(() => {
    api<{ types: { id: string; name: string; price: number; suggested: number; demand: number }[] }>(
      `/api/v1/organizer/events/${eventId}/pricing`,
    )
      .then((d) => setRows(d.types || []))
      .catch(() => {});
  }, [eventId]);
  if (!rows.length) return null;
  return (
    <div className="card space-y-3 p-5">
      <h2 className="font-display text-2xl">Demand pricing</h2>
      <p className="text-xs text-paper/50">Rule-based bump. Not a neural net.</p>
      {rows.map((r) => (
        <div key={r.id} className="flex justify-between text-sm">
          <span>
            {r.name} · {r.demand}% sold
          </span>
          <span>
            {r.price} → {r.suggested}
          </span>
        </div>
      ))}
      <Button
        variant="ghost"
        onClick={async () => {
          try {
            const d = await api<{ types: typeof rows }>(`/api/v1/organizer/events/${eventId}/pricing/apply`, { method: "POST" });
            setRows(d.types);
            toast.success("Prices updated");
          } catch (e) {
            toast.error((e as Error).message);
          }
        }}
      >
        Apply suggested prices
      </Button>
    </div>
  );
}

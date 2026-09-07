"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Badge, Button, Field, Input } from "@/components/ui";

type Live = {
  title: string;
  scannedIn: number;
  sold: number;
  capacity: number;
  recent: { id: string; result: string; gate: string; reason: string; at: string }[];
  staff: { id: string; phone: string; gate: string; role: string; scanCount: number }[];
};

export default function LivePage() {
  const { id } = useParams<{ id: string }>();
  const [live, setLive] = useState<Live | null>(null);
  const [phone, setPhone] = useState("0823333333");
  const [pin, setPin] = useState("123456");
  const [gate, setGate] = useState("Main");

  async function load() {
    const d = await api<Live>(`/api/v1/organizer/events/${id}/live`);
    setLive(d);
  }

  useEffect(() => {
    load();
    const i = setInterval(load, 4000);
    return () => clearInterval(i);
  }, [id]);

  if (!live) return <p>Connecting to gate…</p>;

  const pct = live.sold ? Math.round((live.scannedIn / live.sold) * 100) : 0;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Live ops</p>
        <h1 className="font-display text-4xl">{live.title}</h1>
        <p className="mt-1 text-xs text-paper/50">Event ID for scanner: {id}</p>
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
    </div>
  );
}

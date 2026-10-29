"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, zar } from "@/lib/api";
import { Badge, Button, Field, Input, Select } from "@/components/ui";
import { idempotencyKey, preview, type Speed } from "@/lib/payouts-sameday";

type Req = { id: string; speed: string; gross: number; fee: number; net: number; status: string; createdAt: string };
type View = {
  schedule: "weekly" | "daily" | "instant";
  reservePct: number;
  owed: number;
  available: number;
  bankVerified: boolean;
  provider: string;
  providerLive: boolean;
  requests: Req[];
};

export function SameDayPayouts() {
  const [v, setV] = useState<View | null>(null);
  const [speed, setSpeed] = useState<Speed>("daily");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => api<View>("/api/v1/organizer/payouts/same-day").then(setV).catch(() => setV(null));
  useEffect(() => {
    load();
  }, []);
  if (!v) return null;

  const amt = amount === "" ? Number(v.available) : Number(amount);
  const p = preview(speed, amt, Number(v.available), v.bankVerified);

  async function saveSchedule(schedule: string, reservePct = v!.reservePct) {
    try {
      await api("/api/v1/organizer/payouts/schedule", { method: "PUT", body: JSON.stringify({ schedule, reservePct }) });
      toast.success("Payout schedule saved");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function request() {
    setBusy(true);
    try {
      await api("/api/v1/organizer/payouts/requests", { method: "POST", body: JSON.stringify({ speed, amount: amt, idempotencyKey: idempotencyKey() }) });
      toast.success(speed === "instant" ? "On its way, it should land in minutes" : "Requested, it lands today by 16:00 (next weekday after 14:00)");
      setAmount("");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-2xl">Get paid today</h2>
        {!v.providerLive && <Badge tone="mute">Test mode, no money moves</Badge>}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <div className="text-xs text-mute">Ready to take out</div>
          <div className="font-display text-3xl">{zar(v.available)}</div>
          <div className="text-xs text-mute">
            {zar(v.owed)} owed, {v.reservePct}% kept back for refunds
          </div>
        </div>
        <Field label="Schedule">
          <Select value={v.schedule} onChange={(e) => saveSchedule(e.target.value)}>
            <option value="weekly">Weekly (free)</option>
            <option value="daily">Daily (free)</option>
            <option value="instant">Instant when I ask (1.5% fee)</option>
          </Select>
        </Field>
        <Field label="Reserve kept for refunds (%)">
          <Input type="number" min={0} max={50} defaultValue={v.reservePct} onBlur={(e) => saveSchedule(v.schedule, Number(e.target.value))} />
        </Field>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Amount">
          <Input inputMode="decimal" placeholder={String(v.available)} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Speed">
          <Select value={speed} onChange={(e) => setSpeed(e.target.value as Speed)}>
            <option value="daily">Today by 16:00</option>
            <option value="instant">Instant</option>
          </Select>
        </Field>
        <Button disabled={!p.ok || busy} onClick={request}>
          {p.ok ? `Pay me ${zar(p.net)}` : "Pay me"}
        </Button>
      </div>
      <p className={p.ok ? "text-sm text-mute" : "text-sm text-ember"}>{p.message}</p>
      {v.requests.length > 0 && (
        <ul className="divide-y divide-line text-sm">
          {v.requests.map((r) => (
            <li key={r.id} className="flex justify-between py-2">
              <span>
                {r.speed === "instant" ? "Instant" : "Daily"} · {new Date(r.createdAt).toLocaleString("en-ZA")}
              </span>
              <span>
                {zar(r.net)} <Badge tone={r.status === "paid" ? "moss" : "gold"}>{r.status}</Badge>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

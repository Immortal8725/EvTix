"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { Button, Field, Input, Select } from "@/components/ui";

type Promo = {
  id: string;
  code: string;
  discountType: string;
  value: number;
  redemptionCount: number;
  maxRedemptions?: number;
  active: boolean;
};

type EventRow = { id: string; title: string };

export default function PromosPage() {
  const [promos, setPromos] = useState<Promo[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [code, setCode] = useState("");
  const [type, setType] = useState("percent");
  const [value, setValue] = useState("20");
  const [eventId, setEventId] = useState("");

  async function load() {
    const p = await api<{ promos: Promo[] }>("/api/v1/organizer/promos");
    setPromos(p.promos);
    const e = await api<{ events: EventRow[] }>("/api/v1/organizer/events");
    setEvents(e.events);
  }

  useEffect(() => {
    if (!getToken()) return;
    load().catch((err) => toast.error(err.message));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Growth</p>
        <h1 className="font-display text-5xl">Promo codes</h1>
        <p className="mt-2 text-paper/65">Percent off one event, or a rand amount across your catalogue. Demo: BRAAM20 and EVTIX50 are already live.</p>
      </div>
      <form
        className="card grid gap-3 p-5 md:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api("/api/v1/organizer/promos", {
              method: "POST",
              body: JSON.stringify({
                code,
                discountType: type,
                value,
                eventId: eventId || null,
                maxRedemptions: 100,
              }),
            });
            toast.success("Code is live");
            setCode("");
            load();
          } catch (err) {
            toast.error((err as Error).message);
          }
        }}
      >
        <Field label="Code">
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="STUDENT15" required />
        </Field>
        <Field label="Event (optional)">
          <Select value={eventId} onChange={(e) => setEventId(e.target.value)}>
            <option value="">All my events</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Type">
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="percent">Percent</option>
            <option value="fixed">Fixed rands</option>
          </Select>
        </Field>
        <Field label="Value">
          <Input value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Button className="md:col-span-2">Create code</Button>
      </form>
      <div className="space-y-2">
        {promos.map((p) => (
          <div key={p.id} className="card flex justify-between p-4">
            <div>
              <p className="font-display text-2xl">{p.code}</p>
              <p className="text-sm text-paper/55">
                {p.discountType === "percent" ? `${p.value}% off` : `R${p.value} off`} · {p.redemptionCount}
                {p.maxRedemptions ? `/${p.maxRedemptions}` : ""} used
              </p>
            </div>
            <span className="text-xs text-paper/45">{p.active ? "live" : "off"}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Copy, Insights, Suggestion, engineLabel, forecastBar } from "@/lib/smart-campus";
import { Button, Field, Input, Textarea, Select } from "@/components/ui";

type Ev = { id: string; title: string };

/** Organiser assistant: copy, price suggestion, sales forecast and promo tips. Works without an AI key. */
export default function Assistant() {
  const [f, setF] = useState({ title: "", category: "", city: "", venue: "", when: "", lineup: "", vibe: "" });
  const [copy, setCopy] = useState<Copy | null>(null);
  const [price, setPrice] = useState<Suggestion | null>(null);
  const [student, setStudent] = useState(false);
  const [events, setEvents] = useState<Ev[]>([]);
  const [eventId, setEventId] = useState("");
  const [ins, setIns] = useState<Insights | null>(null);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    api<{ events: Ev[] }>("/api/v1/organizer/events").then((r) => setEvents(r.events)).catch(() => {});
  }, []);

  async function run<T>(key: string, fn: () => Promise<T>, set: (v: T) => void) {
    setBusy(key);
    try { set(await fn()); } catch (e) { toast.error((e as Error).message); } finally { setBusy(""); }
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const bar = ins ? forecastBar(ins.forecast) : null;

  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <header>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Organiser tools</p>
        <h1 className="font-display text-5xl">Assistant</h1>
        <p className="mt-2 text-paper/70">Get event copy, a fair price and a sales forecast with tips to sell more.</p>
      </header>

      <section className="card space-y-4 p-5">
        <h2 className="text-xs uppercase tracking-[0.2em] text-paper/70">Description and poster copy</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title"><Input value={f.title} onChange={set("title")} /></Field>
          <Field label="Category"><Input value={f.category} onChange={set("category")} placeholder="amapiano, gospel, comedy…" /></Field>
          <Field label="City"><Input value={f.city} onChange={set("city")} /></Field>
          <Field label="Venue"><Input value={f.venue} onChange={set("venue")} /></Field>
          <Field label="When"><Input value={f.when} onChange={set("when")} placeholder="Fri 14 Nov, 20:00" /></Field>
          <Field label="Line-up"><Input value={f.lineup} onChange={set("lineup")} /></Field>
        </div>
        <Field label="Vibe (optional)"><Textarea value={f.vibe} onChange={set("vibe")} rows={2} /></Field>
        <Button disabled={!f.title || busy === "copy"} onClick={() => run("copy", () => api<Copy>("/api/v1/organizer/assistant/copy", { method: "POST", body: JSON.stringify(f) }), setCopy)}>
          {busy === "copy" ? "Writing…" : "Write it for me"}
        </Button>
        {copy && (
          <div className="space-y-3">
            <p className="text-xs text-paper/70">{engineLabel(copy.engine)}</p>
            <p className="whitespace-pre-line">{copy.description}</p>
            <div className="rounded-xl border border-gold/40 p-4 text-center">
              {copy.poster.map((l, i) => <p key={i} className={i === 0 ? "font-display text-3xl" : "text-sm"}>{l}</p>)}
            </div>
            <Button variant="ghost" onClick={() => navigator.clipboard.writeText(copy.description).then(() => toast.success("Copied"))}>Copy description</Button>
          </div>
        )}
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="text-xs uppercase tracking-[0.2em] text-paper/70">Price suggestion</h2>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={student} onChange={(e) => setStudent(e.target.checked)} /> Student event</label>
        <Button disabled={busy === "price"} onClick={() => run("price", () => api<{ suggestion: Suggestion }>(`/api/v1/organizer/assistant/price?category=${encodeURIComponent(f.category)}&city=${encodeURIComponent(f.city)}&student=${student}`).then((r) => r.suggestion), setPrice)}>
          Suggest a price
        </Button>
        {price && (
          <div>
            <p className="font-display text-4xl">R{price.suggested}</p>
            <p className="text-sm text-paper/70">Range R{price.low} to R{price.high}. {price.reason}.</p>
          </div>
        )}
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="text-xs uppercase tracking-[0.2em] text-paper/70">Sales forecast and promo tips</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[16rem] flex-1">
            <Field label="Event">
              <Select value={eventId} onChange={(e) => setEventId(e.target.value)}>
                <option value="">Choose an event</option>
                {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
              </Select>
            </Field>
          </div>
          <Button disabled={!eventId || busy === "ins"} onClick={() => run("ins", () => api<Insights>(`/api/v1/organizer/assistant/events/${eventId}/insights`), setIns)}>Forecast</Button>
        </div>
        {ins && bar && (
          <div className="space-y-3">
            <p className="font-semibold">{ins.forecast.outlook}</p>
            <div className="flex h-3 overflow-hidden rounded-full bg-paper/10" aria-label={`${bar.soldPct}% sold`}>
              <div className="bg-gold" style={{ width: `${bar.soldPct}%` }} />
              <div className="bg-gold/40" style={{ width: `${bar.projectedPct}%` }} />
            </div>
            <p className="text-sm text-paper/70">{ins.forecast.sold} sold · about {ins.forecast.perDay} a day · {ins.forecast.projected} expected · {ins.daysLeft} days to go</p>
            <ul className="list-disc space-y-1 pl-5 text-sm">{ins.tips.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        )}
      </section>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, money } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";
import { SEAT_ACTIONS, attributesBody, priceOf, type SeatAction } from "@/lib/seat-extras";
import { seatLabel } from "@/lib/seat-plan";

type Cell = { id: string; number: number; status: string; price?: number; tag?: string };
type Map_ = { seated: boolean; sections: { id: string; name: string; price: number; colour: string; layout?: { kind?: string }; rows: { label: string; seats: Cell[] }[] }[] };

/** Organiser seat tools on a saved map: hold or block seats, tag wheelchair spaces and paint prices. The server checks you own the event. */
export function SeatTools({ eventId }: { eventId: string }) {
  const [map, setMap] = useState<Map_ | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [action, setAction] = useState<SeatAction>("hold");
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => api<Map_>(`/api/v1/events/${eventId}/seats`).then(setMap).catch(() => setMap(null));
  useEffect(() => {
    load();
  }, [eventId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!map?.seated) return null;

  async function apply() {
    const { body, problem } = attributesBody(picked, action, price, note);
    if (problem) return toast.error(problem);
    setBusy(true);
    try {
      const res = await api<Map_ & { changed: number }>(`/api/v1/events/${eventId}/seats/attributes`, { method: "PUT", body: JSON.stringify(body) });
      setMap(res);
      setPicked([]);
      toast.success(`${res.changed} ${res.changed === 1 ? "seat" : "seats"} updated`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const pickRow = (ids: string[]) => setPicked((cur) => (ids.every((id) => cur.includes(id)) ? cur.filter((x) => !ids.includes(x)) : [...new Set([...cur, ...ids])]));

  return (
    <section className="card space-y-4 p-5">
      <div>
        <h2 className="font-display text-2xl">Seat tools</h2>
        <p className="text-sm text-paper/75">Tap seats (or a row label for the whole row), then choose what to do. Held and blocked seats show as not for sale to explorers. Sold seats can&apos;t be changed.</p>
      </div>
      <div className="space-y-3 overflow-x-auto">
        {map.sections.map((s) => (
          <div key={s.id} className="space-y-1 rounded-2xl border-2 p-3" style={{ borderColor: s.colour }}>
            <p className="font-semibold">{s.name} · {money(s.price, "ZAR")}</p>
            {s.rows.map((r) => (
              <div key={r.label} className="flex items-center gap-1">
                <button type="button" className="w-14 shrink-0 text-left text-xs text-paper/80 underline" onClick={() => pickRow(r.seats.map((x) => x.id))}>
                  {s.layout?.kind === "tables" ? `Table ${r.label}` : r.label}
                </button>
                {r.seats.map((c) => {
                  const on = picked.includes(c.id);
                  const custom = c.price != null && Number(c.price) !== Number(s.price);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setPicked((cur) => (on ? cur.filter((x) => x !== c.id) : [...cur, c.id]))}
                      title={`${seatLabel(s.layout?.kind, r.label, c.number)} · ${c.status}${c.tag ? ` · ${c.tag}` : ""} · ${money(priceOf(c, s.price), "ZAR")}`}
                      className={`h-9 w-9 shrink-0 rounded-md border text-[11px] font-semibold ${on ? "border-gold bg-gold text-ink" : c.status === "available" ? "" : "bg-line/40 text-paper/70"} ${custom ? "ring-1 ring-gold-2" : ""}`}
                      style={!on && c.status === "available" ? { borderColor: s.colour } : undefined}
                    >
                      {c.tag === "wheelchair" ? "♿" : c.tag === "companion" ? "C" : c.number}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="What to do">
          <select className="w-full rounded-xl border border-line bg-transparent p-2" value={action} onChange={(e) => setAction(e.target.value as SeatAction)}>
            {SEAT_ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </Field>
        {action === "price" && (
          <Field label="Price per seat (R)">
            <Input value={price} inputMode="decimal" onChange={(e) => setPrice(e.target.value)} />
          </Field>
        )}
        {(action === "hold" || action === "block") && (
          <Field label="Note (only you see this)">
            <Input value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} />
          </Field>
        )}
      </div>
      <Button disabled={busy || !picked.length} onClick={apply}>
        Apply to {picked.length || ""} {picked.length === 1 ? "seat" : "seats"}
      </Button>
    </section>
  );
}

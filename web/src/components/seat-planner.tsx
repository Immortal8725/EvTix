"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";
import { SEAT_TEMPLATES, fromTemplate } from "@/lib/seat-templates";
import { seatLift, sectionTransform } from "@/lib/seat-extras";
import {
  clamp,
  copyPlan,
  MAX_TABLE_SEATS,
  fromApi,
  newSection,
  nextRowLabel,
  parseAisles,
  planProblems,
  seatCount,
  toPayload,
  toPercent,
  withAisles,
  type PlanSection,
  type PlanStage,
} from "@/lib/seat-plan";

type Drag = { kind: "section"; key: string; dx: number; dy: number } | { kind: "stage"; dx: number; dy: number };

/** Drag-and-drop seat planner: place sections and the stage on a floor plan, then shape rows, seats and aisles. */
export function SeatPlanner({ eventId }: { eventId: string }) {
  const floor = useRef<HTMLDivElement>(null);
  const [sections, setSections] = useState<PlanSection[]>([]);
  const [stage, setStage] = useState<PlanStage | null>({ x: 50, y: 6, w: 50, label: "Stage" });
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [aisleText, setAisleText] = useState("");
  const [venues, setVenues] = useState<{ id: string; name: string; city?: string; seatCount: number }[]>([]);
  const [venueId, setVenueId] = useState<string | null>(null);
  const [newVenue, setNewVenue] = useState({ name: "", address: "", city: "" });

  useEffect(() => {
    api<{ id: string; name: string; city?: string; seatCount: number }[]>("/api/v1/organizer/venues").then(setVenues).catch(() => undefined);
  }, []);

  function replacePlan(next: { sections: PlanSection[]; stage: PlanStage | null }, what: string) {
    if (sections.length && !window.confirm(`Replace this event's plan with ${what}? Unsaved changes are lost.`)) return false;
    setSections(next.sections);
    setStage(next.stage);
    setSelected(next.sections[0]?.key ?? null);
    return true;
  }

  async function applyVenue(id: string) {
    if (!id) return;
    try {
      const v = await api<{ id: string; name: string; plan: Parameters<typeof copyPlan>[0] }>(`/api/v1/organizer/venues/${id}`);
      if (replacePlan(copyPlan(v.plan), v.name)) {
        setVenueId(v.id);
        toast.success(`Copied ${v.name}. Changes here stay on this event until you choose Update saved venue.`);
      }
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function saveVenue(update: boolean) {
    const problems = planProblems(sections);
    if (problems.length) return toast.error(problems[0]);
    const plan = toPayload(sections, stage);
    try {
      if (update && venueId) {
        await api(`/api/v1/organizer/venues/${venueId}`, { method: "PATCH", body: JSON.stringify({ plan }) });
        toast.success("Saved venue updated. Other events keep their own copies.");
      } else {
        const v = await api<{ id: string; name: string; city?: string; seatCount: number }>("/api/v1/organizer/venues", {
          method: "POST",
          body: JSON.stringify({ ...newVenue, plan }),
        });
        setVenues((all) => [...all, v]);
        setVenueId(v.id);
        setNewVenue({ name: "", address: "", city: "" });
        toast.success(`${v.name} saved. Pick it in any of your events.`);
      }
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  useEffect(() => {
    api<{ seated: boolean; sections: Parameters<typeof fromApi>[0]; stage?: Partial<PlanStage> }>(`/api/v1/events/${eventId}/seats`)
      .then((m) => {
        const loaded = fromApi(m.sections);
        setSections(loaded);
        setSelected(loaded[0]?.key ?? null);
        if (m.stage && m.stage.label) setStage({ x: m.stage.x ?? 50, y: m.stage.y ?? 6, w: m.stage.w ?? 50, label: m.stage.label });
        setLocked((m.sections || []).some((s) => s.rows.some((r) => (r.seats as { status: string }[]).some((x) => x.status !== "available"))));
      })
      .catch(() => undefined);
  }, [eventId]);

  const current = sections.find((s) => s.key === selected) || null;
  useEffect(() => setAisleText(current?.aisles.join(", ") ?? ""), [current?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  function patch(key: string, change: Partial<PlanSection>) {
    setSections((all) => all.map((s) => (s.key === key ? { ...s, ...change } : s)));
  }

  function start(e: React.PointerEvent, d: { kind: "section"; key: string; x: number; y: number } | { kind: "stage"; x: number; y: number }) {
    if (!floor.current) return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const p = toPercent(e.clientX, e.clientY, floor.current.getBoundingClientRect());
    if (d.kind === "section") {
      setSelected(d.key);
      setDrag({ kind: "section", key: d.key, dx: p.x - d.x, dy: p.y - d.y });
    } else setDrag({ kind: "stage", dx: p.x - d.x, dy: p.y - d.y });
  }

  function move(e: React.PointerEvent) {
    if (!drag || !floor.current) return;
    const p = toPercent(e.clientX, e.clientY, floor.current.getBoundingClientRect());
    const x = Math.round(clamp(p.x - drag.dx, 0, 100));
    const y = Math.round(clamp(p.y - drag.dy, 0, 100));
    if (drag.kind === "section") patch(drag.key, { x, y });
    else setStage((s) => (s ? { ...s, x, y } : s));
  }

  /** Keyboard nudging so the planner works without a mouse. */
  function nudge(e: React.KeyboardEvent, key: string) {
    const step = e.shiftKey ? 5 : 1;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    const s = sections.find((x) => x.key === key);
    if (s) patch(key, { x: clamp(s.x + d[0], 0, 100), y: clamp(s.y + d[1], 0, 100) });
  }

  async function save(off = false) {
    const problems = off ? [] : planProblems(sections);
    if (problems.length) {
      toast.error(problems[0]);
      return;
    }
    setBusy(true);
    try {
      await api(`/api/v1/events/${eventId}/seat-map`, { method: "PUT", body: JSON.stringify(off ? { sections: [] } : toPayload(sections, stage)) });
      if (off) setSections([]);
      toast.success(off ? "Reserved seating is off. Explorers see general admission tickets." : `Seat plan saved · ${seatCount(sections)} seats`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {locked && (
        <p className="rounded-2xl border border-line p-3 text-sm text-paper/80" role="status">
          Some seats are already held or sold, so the plan is locked. You can still look at it.
        </p>
      )}
      {!locked && (
        <div className="space-y-3 rounded-3xl border border-line p-4">
          <p className="text-sm font-semibold">Start from a template</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {SEAT_TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                data-template={t.id}
                onClick={() => {
                  const next = fromTemplate(t.id);
                  if (next && replacePlan(next, `the ${t.name} template`)) setVenueId(null);
                }}
                className="rounded-2xl border border-line p-3 text-left hover:border-gold focus-visible:ring-2 focus-visible:ring-gold"
              >
                <span className="block font-semibold">{t.name}</span>
                <span className="block text-xs text-paper/75">{t.blurb}</span>
              </button>
            ))}
          </div>
          <Field label="Or use one of your saved venues">
            <select
              className="w-full rounded-xl border border-line bg-transparent p-2"
              value={venueId ?? ""}
              onChange={(e) => applyVenue(e.target.value)}
              aria-label="Saved venue"
            >
              <option value="">{venues.length ? "Choose a saved venue…" : "No saved venues yet"}</option>
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                  {v.city ? ` · ${v.city}` : ""} · {v.seatCount} seats
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="ghost"
          disabled={locked || sections.length >= 12}
          onClick={() => {
            const s = newSection(sections.length);
            setSections((all) => [...all, s]);
            setSelected(s.key);
          }}
        >
          Add section
        </Button>
        <Button variant="ghost" disabled={locked} onClick={() => setStage((s) => (s ? null : { x: 50, y: 6, w: 50, label: "Stage" }))}>
          {stage ? "Remove stage" : "Add stage"}
        </Button>
        <span className="self-center text-sm text-paper/75">{seatCount(sections)} seats in {sections.length} {sections.length === 1 ? "section" : "sections"}</span>
      </div>

      <div
        ref={floor}
        onPointerMove={move}
        onPointerUp={() => setDrag(null)}
        onPointerLeave={() => setDrag(null)}
        className="relative w-full touch-none select-none overflow-hidden rounded-3xl border border-line bg-[color-mix(in_oklab,var(--gold)_10%,transparent)]"
        style={{ aspectRatio: "4 / 3", backgroundImage: "radial-gradient(var(--line) 1px, transparent 1px)", backgroundSize: "5% 6.66%" }}
        aria-label="Floor plan. Drag sections and the stage to place them."
      >
        {stage && (
          <div
            role="button"
            tabIndex={0}
            aria-label={`${stage.label}, drag to move`}
            onPointerDown={(e) => !locked && start(e, { kind: "stage", x: stage.x, y: stage.y })}
            className="absolute flex -translate-x-1/2 cursor-grab items-center justify-center rounded-b-[40%] bg-gold py-2 text-xs font-bold uppercase tracking-[0.2em] text-ink shadow"
            style={{ left: `${stage.x}%`, top: `${stage.y}%`, width: `${stage.w}%` }}
          >
            {stage.label}
          </div>
        )}
        {sections.map((s) => {
          const widest = Math.max(1, ...s.rows.map((r) => r.seats + s.aisles.filter((a) => a < r.seats).length));
          const cell = Math.max(6, Math.min(14, Math.floor(260 / widest)));
          return (
            <div
              key={s.key}
              role="button"
              tabIndex={0}
              aria-label={`${s.name}, ${s.rows.length} rows. Drag or use arrow keys to move.`}
              aria-pressed={selected === s.key}
              onKeyDown={(e) => !locked && nudge(e, s.key)}
              onFocus={() => setSelected(s.key)}
              onPointerDown={(e) => (locked ? setSelected(s.key) : start(e, { kind: "section", key: s.key, x: s.x, y: s.y }))}
              className={`absolute cursor-grab rounded-2xl border-2 bg-card/90 p-2 shadow-sm ${selected === s.key ? "ring-2 ring-gold" : ""}`}
              style={{ left: `${s.x}%`, top: `${s.y}%`, borderColor: s.colour, transform: `translateX(-50%) ${sectionTransform(s) ?? ""}` }}
            >
              <p className="mb-1 whitespace-nowrap text-center text-[11px] font-semibold">
                {s.name} · R{s.price}
              </p>
              {s.kind === "tables" ? (
                <div className="grid grid-cols-5 gap-1">
                  {s.rows.map((r) => (
                    <span
                      key={r.label}
                      title={`Table ${r.label} · ${r.seats} seats`}
                      className="flex h-7 w-7 items-center justify-center rounded-full border-2 text-[9px] font-semibold"
                      style={{ borderColor: s.colour, borderStyle: "dotted" }}
                    >
                      {r.label}
                    </span>
                  ))}
                </div>
              ) : s.rows.map((r) => (
                <div key={r.label} className="flex items-center gap-[2px]">
                  <span className="w-4 text-[9px] text-paper/70">{r.label}</span>
                  {withAisles(Array.from({ length: Math.max(0, Math.min(80, r.seats)) }, (_, i) => ({ number: i + 1 })), s.aisles).map((seat, i) =>
                    seat ? (
                      <span key={i} className="inline-block rounded-[3px]" style={{ width: cell, height: cell, background: s.colour, marginTop: seatLift(s.shape === "curved" ? s.curve ?? 40 : 0, i, Math.min(80, r.seats) + s.aisles.filter((a) => a < r.seats).length, cell) }} />
                    ) : (
                      <span key={i} style={{ width: cell }} aria-hidden />
                    ),
                  )}
                </div>
              ))}
            </div>
          );
        })}
        {!sections.length && (
          <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-paper/75">
            No reserved seating yet. Add a section to start, or leave this empty to sell general admission.
          </p>
        )}
      </div>

      {current && (
        <div className="grid gap-4 rounded-3xl border border-line p-4 md:grid-cols-2">
          <div className="space-y-3">
            <Field label="Section name">
              <Input value={current.name} disabled={locked} maxLength={60} onChange={(e) => patch(current.key, { name: e.target.value })} />
            </Field>
            <Field label="Price per seat (R) · becomes this section's ticket type">
              <Input value={current.price} disabled={locked} inputMode="decimal" onChange={(e) => patch(current.key, { price: e.target.value })} />
            </Field>
            {current.kind !== "tables" && <Field label="Aisle after seat numbers (e.g. 4, 10)">
              <Input
                value={aisleText}
                disabled={locked}
                onChange={(e) => setAisleText(e.target.value)}
                onBlur={() => patch(current.key, { aisles: parseAisles(aisleText) })}
              />
            </Field>}
            <Field label="Section type">
              <select
                className="w-full rounded-xl border border-line bg-transparent p-2"
                value={current.kind ?? "rows"}
                disabled={locked}
                onChange={(e) => {
                  const kind = e.target.value === "tables" ? "tables" : "rows";
                  const rows = kind === "tables"
                    ? current.rows.map((r, i) => ({ label: String(i + 1), seats: Math.min(MAX_TABLE_SEATS, r.seats) }))
                    : current.rows.map((r, i) => ({ label: String.fromCharCode(65 + (i % 26)), seats: r.seats }));
                  patch(current.key, { kind, rows, aisles: [] });
                }}
              >
                <option value="rows">Rows of seats</option>
                <option value="tables">Round tables</option>
              </select>
            </Field>
            {current.kind !== "tables" && (
              <div className="space-y-2 rounded-2xl border border-line p-3">
                <Field label="Hall shape">
                  <select
                    className="w-full rounded-xl border border-line bg-transparent p-2"
                    value={current.shape ?? "rows"}
                    disabled={locked}
                    onChange={(e) => patch(current.key, { shape: e.target.value === "curved" ? "curved" : "rows", curve: e.target.value === "curved" ? current.curve || 40 : 0 })}
                  >
                    <option value="rows">Straight rows</option>
                    <option value="curved">Curved rows</option>
                  </select>
                </Field>
                {current.shape === "curved" && (
                  <label className="block text-sm">
                    Curve {current.curve ?? 40}
                    <input type="range" min={0} max={100} className="w-full" disabled={locked} value={current.curve ?? 40} onChange={(e) => patch(current.key, { curve: Number(e.target.value) })} />
                  </label>
                )}
                <label className="block text-sm">
                  Angle {current.angle ?? 0}°
                  <input type="range" min={-45} max={45} className="w-full" disabled={locked} value={current.angle ?? 0} onChange={(e) => patch(current.key, { angle: Number(e.target.value) })} />
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" disabled={locked} checked={!!current.mirror} onChange={(e) => patch(current.key, { mirror: e.target.checked })} />
                  Mirror (for the other side of the hall)
                </label>
              </div>
            )}
            <div className="flex items-center gap-3">
              <label className="text-sm text-paper/80" htmlFor="sec-colour">Colour</label>
              <input id="sec-colour" type="color" value={current.colour} disabled={locked} onChange={(e) => patch(current.key, { colour: e.target.value })} />
              <Button
                variant="ghost"
                disabled={locked}
                onClick={() => {
                  setSections((all) => all.filter((s) => s.key !== current.key));
                  setSelected(null);
                }}
              >
                Delete section
              </Button>
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold">{current.kind === "tables" ? "Tables" : "Rows"}</p>
            {current.rows.map((r, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input
                  aria-label={`Row ${i + 1} label`}
                  style={{ width: 64 }}
                  value={r.label}
                  disabled={locked}
                  maxLength={3}
                  onChange={(e) => patch(current.key, { rows: current.rows.map((x, j) => (j === i ? { ...x, label: e.target.value.toUpperCase() } : x)) })}
                />
                <Input
                  aria-label={`Seats in ${current.kind === "tables" ? "table" : "row"} ${r.label}`}
                  style={{ width: 84 }}
                  type="number"
                  min={1}
                  max={current.kind === "tables" ? MAX_TABLE_SEATS : 80}
                  value={r.seats}
                  disabled={locked}
                  onChange={(e) => patch(current.key, { rows: current.rows.map((x, j) => (j === i ? { ...x, seats: Number(e.target.value) } : x)) })}
                />
                <span className="text-xs text-paper/70">seats</span>
                <button
                  type="button"
                  className="ml-auto text-xs text-paper/75 underline"
                  disabled={locked || current.rows.length < 2}
                  onClick={() => patch(current.key, { rows: current.rows.filter((_, j) => j !== i) })}
                >
                  Remove
                </button>
              </div>
            ))}
            <Button
              variant="ghost"
              disabled={locked || current.rows.length >= 40}
              onClick={() =>
                patch(current.key, { rows: [...current.rows, { label: nextRowLabel(current.rows, current.kind), seats: current.rows[current.rows.length - 1]?.seats || 10 }] })
              }
            >
              {current.kind === "tables" ? "Add table" : "Add row"}
            </Button>
          </div>
        </div>
      )}

      {stage && !locked && (
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Stage label">
            <Input value={stage.label} maxLength={40} onChange={(e) => setStage({ ...stage, label: e.target.value })} />
          </Field>
          <Field label="Stage width (%)">
            <Input type="number" min={10} max={100} value={stage.w} onChange={(e) => setStage({ ...stage, w: clamp(Number(e.target.value), 10, 100) })} />
          </Field>
        </div>
      )}

      <p className="text-sm text-paper/75">
        Explorers pick their seat on the event page. A pick is held for 10 minutes while they pay, then goes back on sale. Seats can never be sold twice.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="ember" disabled={busy || locked || !sections.length} onClick={() => save()}>
          Save seat plan
        </Button>
        <Button variant="ghost" disabled={busy || locked} onClick={() => save(true)}>
          Turn reserved seating off
        </Button>
        {venueId && (
          <Button variant="ghost" disabled={!sections.length} onClick={() => saveVenue(true)}>
            Update saved venue
          </Button>
        )}
      </div>
      {sections.length > 0 && (
        <div className="space-y-2 rounded-3xl border border-line p-4">
          <p className="text-sm font-semibold">Save this layout as a venue</p>
          <p className="text-xs text-paper/75">Reuse it for your other events here. Each event gets its own copy.</p>
          <div className="grid gap-2 sm:grid-cols-3">
            <Input placeholder="Venue name" aria-label="Venue name" maxLength={120} value={newVenue.name} onChange={(e) => setNewVenue({ ...newVenue, name: e.target.value })} />
            <Input placeholder="Address" aria-label="Venue address" maxLength={200} value={newVenue.address} onChange={(e) => setNewVenue({ ...newVenue, address: e.target.value })} />
            <Input placeholder="City" aria-label="Venue city" maxLength={80} value={newVenue.city} onChange={(e) => setNewVenue({ ...newVenue, city: e.target.value })} />
          </div>
          <Button variant="ghost" disabled={!newVenue.name.trim()} onClick={() => saveVenue(false)}>
            Save as new venue
          </Button>
        </div>
      )}
    </div>
  );
}

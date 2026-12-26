"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CrewSummary } from "@/components/crew-card";
import { ServicesBridgeBanner } from "@/components/services-bridge-banner";
import { Badge, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { api, when, zar } from "@/lib/api";
import { CREW_ROLES, CREW_SHIFTS, crewLabel, type CrewCard, type HireRequest } from "@/lib/crew";

type Ev = { id: string; title: string; city?: string; startDateTime?: string };
type Search = { event: { id: string; title: string; hasLocation: boolean }; crew: CrewCard[]; outOfRange: number };

const STATUS_TONE: Record<string, "gold" | "moss" | "danger" | "mute"> = { pending: "gold", accepted: "moss", declined: "danger", cancelled: "mute" };

/** Find crew by skill and distance from the venue, then send a hire request. Phone numbers only after acceptance. */
export default function FindCrew() {
  const [events, setEvents] = useState<Ev[]>([]);
  const [eventId, setEventId] = useState("");
  const [skill, setSkill] = useState("");
  const [km, setKm] = useState("50");
  const [res, setRes] = useState<Search | null>(null);
  const [requests, setRequests] = useState<HireRequest[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState({ role: "", shift: "show", rate: "", message: "" });

  const loadRequests = useCallback(async () => {
    try {
      setRequests((await api<{ requests: HireRequest[] }>("/api/v1/organizer/crew/requests")).requests);
    } catch {
      /* shown by search */
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const d = await api<{ events: Ev[] }>("/api/v1/organizer/events");
        setEvents(d.events);
        setEventId(new URLSearchParams(window.location.search).get("event") || d.events[0]?.id || "");
      } catch (e) {
        toast.error((e as Error).message);
      }
    })();
    loadRequests();
  }, [loadRequests]);

  const search = useCallback(async () => {
    if (!eventId) return;
    try {
      const q = new URLSearchParams({ maxKm: km, ...(skill ? { role: skill } : {}) });
      setRes(await api<Search>(`/api/v1/organizer/events/${eventId}/crew/search?${q}`));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, [eventId, skill, km]);

  useEffect(() => {
    search();
  }, [search]);

  async function send(c: CrewCard) {
    try {
      await api(`/api/v1/organizer/events/${eventId}/crew/requests`, {
        method: "POST",
        body: JSON.stringify({ crewId: c.id, role: form.role || c.roles[0], shift: form.shift, rate: form.rate || c.dayRate, message: form.message }),
      });
      toast.success(`Request sent to ${c.name}`);
      setOpen(null);
      loadRequests();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-gold">Event Crew (Gigs)</p>
          <h1 className="font-display text-4xl">Find crew</h1>
          <p className="text-paper/70">Search by skill and distance from your venue. You&apos;ll get their number once they accept.</p>
        </div>
        <Link href="/organizer/crew" className="text-sm text-gold hover:underline">
          ← Crew desk
        </Link>
      </div>
      <ServicesBridgeBanner />

      <div className="card grid gap-3 p-4 md:grid-cols-3">
        <Field label="Event">
          <Select value={eventId} onChange={(e) => setEventId(e.target.value)}>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
                {e.city ? ` · ${e.city}` : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Skill">
          <Select value={skill} onChange={(e) => setSkill(e.target.value)}>
            <option value="">All skills</option>
            {CREW_ROLES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Within">
          <Select value={km} onChange={(e) => setKm(e.target.value)}>
            {["10", "25", "50", "100", "200"].map((k) => (
              <option key={k} value={k}>
                {k} km of the venue
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {res && (
        <p className="text-sm text-paper/70">
          {res.crew.length} crew found{res.outOfRange ? ` · ${res.outOfRange} more are outside this distance or their travel range` : ""}
          {!res.event.hasLocation ? " · this event has no map pin, so distance can't be used" : ""}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {res?.crew.map((c) => (
          <CrewSummary key={c.id} c={c}>
            {open === c.id ? (
              <form
                className="grid gap-2 border-t border-line pt-3 md:grid-cols-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  send(c);
                }}
              >
                <Field label="Skill">
                  <Select value={form.role || c.roles[0]} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                    {c.roles.map((r) => (
                      <option key={r} value={r}>
                        {crewLabel(r)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Shift">
                  <Select value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value })}>
                    {CREW_SHIFTS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Rate (R)">
                  <Input inputMode="decimal" required value={form.rate} placeholder={c.dayRate ? String(c.dayRate) : ""} onChange={(e) => setForm({ ...form, rate: e.target.value })} />
                </Field>
                <Field label="Message">
                  <Textarea rows={2} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Times, dress code, what to bring" />
                </Field>
                <div className="flex gap-2 md:col-span-2">
                  <Button type="submit">Send request</Button>
                  <Button type="button" variant="ghost" onClick={() => setOpen(null)}>
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <Button
                variant="ghost"
                onClick={() => {
                  setForm({ role: c.roles[0], shift: "show", rate: c.dayRate ? String(c.dayRate) : "", message: "" });
                  setOpen(c.id);
                }}
              >
                Request to hire
              </Button>
            )}
          </CrewSummary>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-2xl">Your hire requests</h2>
        {!requests.length && <p className="text-paper/70">No requests yet.</p>}
        {requests.map((r) => (
          <div key={r.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">
                {r.crewName} · {crewLabel(r.role)} · {crewLabel(r.shift)} · {zar(r.rate)}
              </p>
              <p className="text-sm text-paper/70">
                {r.eventTitle} · sent {when(r.createdAt)}
                {r.declineReason ? ` · ${r.declineReason}` : ""}
              </p>
              {r.contactPhone && (
                <p className="mt-1 text-sm">
                  Call or WhatsApp:{" "}
                  <a className="font-semibold text-gold hover:underline" href={`tel:${r.contactPhone}`}>
                    {r.contactPhone}
                  </a>
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge>
              {r.status === "pending" && (
                <Button
                  variant="ghost"
                  onClick={async () => {
                    try {
                      await api(`/api/v1/organizer/crew/requests/${r.id}/cancel`, { method: "POST", body: "{}" });
                      loadRequests();
                    } catch (e) {
                      toast.error((e as Error).message);
                    }
                  }}
                >
                  Cancel
                </Button>
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

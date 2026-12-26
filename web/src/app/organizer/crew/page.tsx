"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar } from "@/lib/api";
import { crewLabel, CREW_ROLES, CREW_SHIFTS } from "@/lib/crew";
import { Button, Field, Input, Select } from "@/components/ui";
import { ServicesBridgeBanner } from "@/components/services-bridge-banner";

type CrewPerson = { id: string; name: string; city: string; roles: string[]; dayRate?: number };
type ResponseRow = { id: string; name: string; city: string; kind: string; amount?: number; note: string; status: string };
type Need = {
  id: string;
  eventId: string;
  eventTitle: string;
  role: string;
  shift: string;
  headcount: number;
  filled: number;
  rate: number;
  note: string;
  status: string;
  responses: ResponseRow[];
};
type Booking = { id: string; eventTitle: string; name: string; role: string; shift: string; rate: number; source: string; status: string };
type Desk = {
  events: { id: string; title: string; city: string; status: string }[];
  roster: CrewPerson[];
  needs: Need[];
  bookings: Booking[];
};

export default function OrganizerCrewPage() {
  const [desk, setDesk] = useState<Desk | null>(null);
  const [err, setErr] = useState("");
  const [eventId, setEventId] = useState("");
  const [role, setRole] = useState("security");
  const [shift, setShift] = useState("doors");
  const [headcount, setHeadcount] = useState("4");
  const [rate, setRate] = useState("900");
  const [note, setNote] = useState("Doors from 18:00 until close.");
  const [crewId, setCrewId] = useState("");
  const [hireRole, setHireRole] = useState("security");
  const [hireShift, setHireShift] = useState("show");
  const [hireRate, setHireRate] = useState("950");

  async function load() {
    const data = await api<Desk>("/api/v1/organizer/crew");
    setDesk(data);
    setEventId((current) => current || new URLSearchParams(window.location.search).get("event") || data.events[0]?.id || "");
    if (!crewId && data.roster[0]) {
      setCrewId(data.roster[0].id);
      if (data.roster[0].roles[0]) setHireRole(data.roster[0].roles[0]);
      if (data.roster[0].dayRate != null) setHireRate(String(data.roster[0].dayRate));
    }
  }

  useEffect(() => {
    if (!getToken()) {
      setErr("login");
      return;
    }
    load().catch((e) => setErr(e.message));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per id; load/send only read state
  }, []);

  if (err === "login") return <Link href="/login" className="text-gold">Sign in</Link>;
  if (err && !desk) return <p className="text-paper/70">{err}</p>;
  if (!desk) return <p>Loading crew desk…</p>;

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Event Crew (Gigs)</p>
        <h1 className="font-display text-5xl">Hire crew</h1>
        <Link href="/organizer/crew/find" className="mt-2 inline-block rounded-full bg-action px-4 py-2 text-sm font-semibold text-action-fg">
          Find crew by skill and distance →
        </Link>
        <p className="mt-2 max-w-2xl text-paper/70">
          Post a call on an event, or hire someone already on the Azantix roster. Bids and interest show up here. You pick who works the show.
        </p>
        <ServicesBridgeBanner className="mt-3" />
      </div>

      <form
        className="card grid gap-3 p-5 md:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api(`/api/v1/organizer/events/${eventId}/crew/needs`, {
              method: "POST",
              body: JSON.stringify({ role, shift, headcount, rate, note }),
            });
            toast.success("Call is live");
            load();
          } catch (error) {
            toast.error((error as Error).message);
          }
        }}
      >
        <h2 className="font-display text-3xl md:col-span-2">Post a need</h2>
        <Field label="Event">
          <Select value={eventId} onChange={(e) => setEventId(e.target.value)}>
            {desk.events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title} · {event.city}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Role">
          <Select value={role} onChange={(e) => setRole(e.target.value)}>
            {CREW_ROLES.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Shift">
          <Select value={shift} onChange={(e) => setShift(e.target.value)}>
            {CREW_SHIFTS.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Headcount">
          <Input value={headcount} onChange={(e) => setHeadcount(e.target.value)} />
        </Field>
        <Field label="Offered rate ZAR">
          <Input value={rate} onChange={(e) => setRate(e.target.value)} />
        </Field>
        <Field label="Note">
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <Button className="self-end" disabled={!eventId}>Post call</Button>
      </form>

      <form
        className="card grid gap-3 p-5 md:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api(`/api/v1/organizer/events/${eventId}/crew/hire`, {
              method: "POST",
              body: JSON.stringify({ crewId, role: hireRole, shift: hireShift, rate: hireRate }),
            });
            toast.success("Crew booked");
            load();
          } catch (error) {
            toast.error((error as Error).message);
          }
        }}
      >
        <h2 className="font-display text-3xl md:col-span-2">Hire from the roster</h2>
        <Field label="Person">
          <Select
            value={crewId}
            onChange={(e) => {
              const id = e.target.value;
              setCrewId(id);
              const person = desk.roster.find((item) => item.id === id);
              if (person?.roles[0]) setHireRole(person.roles[0]);
              if (person?.dayRate != null) setHireRate(String(person.dayRate));
            }}
          >
            {desk.roster.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name} · {person.city} · {person.roles.map((item) => crewLabel(item)).join(", ")}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Event">
          <Select value={eventId} onChange={(e) => setEventId(e.target.value)}>
            {desk.events.map((event) => (
              <option key={event.id} value={event.id}>{event.title}</option>
            ))}
          </Select>
        </Field>
        <Field label="Role">
          <Select value={hireRole} onChange={(e) => setHireRole(e.target.value)}>
            {CREW_ROLES.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Shift">
          <Select value={hireShift} onChange={(e) => setHireShift(e.target.value)}>
            {CREW_SHIFTS.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Rate ZAR">
          <Input value={hireRate} onChange={(e) => setHireRate(e.target.value)} />
        </Field>
        <Button className="self-end" disabled={!eventId || !crewId}>Hire</Button>
      </form>

      <section className="space-y-3">
        <h2 className="font-display text-3xl">Calls, bids, interest</h2>
        {desk.needs.map((need) => (
          <article key={need.id} className="card space-y-3 p-5">
            <div>
              <p className="text-xs uppercase text-gold">
                {crewLabel(need.role)} · {crewLabel(need.shift)} · {need.status}
              </p>
              <h3 className="font-display text-2xl">{need.eventTitle}</h3>
              <p className="text-sm text-paper/70">
                {zar(need.rate)} · {need.filled}/{need.headcount} booked{need.note ? ` · ${need.note}` : ""}
              </p>
            </div>
            {need.responses.map((response) => (
              <div key={response.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3 text-sm">
                <span>
                  {response.name} · {response.city} · {response.kind === "bid" && response.amount != null ? zar(response.amount) : "Interest"} · {response.status}
                  {response.note && <span className="block text-xs text-paper/70">{response.note}</span>}
                </span>
                {need.status === "open" && response.status === "open" && (
                  <Button
                    variant="ghost"
                    onClick={async () => {
                      try {
                        await api(`/api/v1/organizer/crew/needs/${need.id}/pick/${response.id}`, { method: "POST" });
                        toast.success("Crew picked");
                        load();
                      } catch (error) {
                        toast.error((error as Error).message);
                      }
                    }}
                  >
                    Pick
                  </Button>
                )}
              </div>
            ))}
            {!need.responses.length && <p className="text-sm text-paper/70">No bids or interest yet.</p>}
          </article>
        ))}
        {!desk.needs.length && <p className="text-paper/70">No calls posted yet.</p>}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-3xl">Booked on your events</h2>
        {desk.bookings.map((booking) => (
          <div key={booking.id} className="card p-4 text-sm">
            {booking.name} · {booking.eventTitle} · {crewLabel(booking.role)} · {crewLabel(booking.shift)} · {zar(booking.rate)} · {booking.source}
          </div>
        ))}
        {!desk.bookings.length && <p className="text-paper/70">Nobody booked yet.</p>}
      </section>
    </div>
  );
}

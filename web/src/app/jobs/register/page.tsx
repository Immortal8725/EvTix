"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, setSession, zar, type User } from "@/lib/api";
import { crewLabel, CREW_ROLES } from "@/lib/crew";
import { Button, Field, Input, Textarea } from "@/components/ui";

type CrewCard = {
  id: string;
  name: string;
  city: string;
  roles: string[];
  dayRate?: number;
  bio: string;
  roster: string;
};

type Mine = {
  crew: CrewCard;
  responses: { id: string; kind: string; status: string; amount?: number; note: string; role?: string; shift?: string; eventTitle?: string }[];
  bookings: { id: string; eventTitle: string; role: string; shift: string; rate: number; status: string; source: string }[];
};

export default function JoinCrewPage() {
  const [mode, setMode] = useState<"loading" | "signin" | "form" | "roster">("loading");
  const [mine, setMine] = useState<Mine | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [city, setCity] = useState("Johannesburg");
  const [roles, setRoles] = useState<string[]>(["sound"]);
  const [dayRate, setDayRate] = useState("");
  const [bio, setBio] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      setMode("signin");
      return;
    }
    api<Mine>("/api/v1/crew/me")
      .then((data) => {
        setMine(data);
        setMode("roster");
      })
      .catch(() => setMode("form"));
  }, []);

  function toggle(role: string) {
    setRoles((current) => (current.includes(role) ? current.filter((item) => item !== role) : [...current, role]));
  }

  if (mode === "loading") return <p>Loading roster…</p>;

  if (mode === "signin") {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <h1 className="font-display text-4xl">Join the Azantix roster</h1>
        <p className="text-paper/70">Sign in with your phone, then come back. Crew are people on the Azantix roster.</p>
        <Link href="/login" className="inline-block rounded-full bg-action px-5 py-2.5 text-sm font-semibold text-action-fg">
          Sign in
        </Link>
      </div>
    );
  }

  if (mode === "roster" && mine) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <p className="text-xs uppercase tracking-[0.2em] text-gold">{mine.crew.roster} roster</p>
        <h1 className="font-display text-5xl">{mine.crew.name}</h1>
        <p className="text-paper/70">
          {mine.crew.city}
          {mine.crew.dayRate != null ? ` · ${zar(mine.crew.dayRate)} / day` : ""} · {mine.crew.roles.map((role) => crewLabel(role)).join(" · ")}
        </p>
        {mine.crew.bio && <p className="text-paper/70">{mine.crew.bio}</p>}
        <section className="space-y-2">
          <h2 className="font-display text-3xl">Your calls</h2>
          {mine.responses.map((response) => (
            <div key={response.id} className="card p-4 text-sm">
              {response.eventTitle} · {crewLabel(response.role)} · {crewLabel(response.shift)} · {response.kind} · {response.status}
              {response.amount != null ? ` · ${zar(response.amount)}` : ""}
            </div>
          ))}
          {!mine.responses.length && <p className="text-paper/70">You have not bid or shown interest yet. Open calls are on the crew board.</p>}
        </section>
        <section className="space-y-2">
          <h2 className="font-display text-3xl">Booked</h2>
          {mine.bookings.map((booking) => (
            <div key={booking.id} className="card p-4 text-sm">
              {booking.eventTitle} · {crewLabel(booking.role)} · {crewLabel(booking.shift)} · {zar(booking.rate)} · {booking.status}
            </div>
          ))}
          {!mine.bookings.length && <p className="text-paper/70">No bookings yet. An organiser hires you, or picks your bid.</p>}
        </section>
        <Link href="/jobs" className="text-sm text-gold">
          Back to open calls
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <h1 className="font-display text-4xl">Join the Azantix roster</h1>
      <p className="text-paper/70">
        You register as yourself and belong to Azantix. Organisers hire you onto a show, or you answer a call for sound, security, bar, lighting, or doors.
      </p>
      <form
        className="card space-y-4 p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const res = await api<{ accessToken: string; user: User; crew: CrewCard }>("/api/v1/crew/register", {
              method: "POST",
              body: JSON.stringify({
                firstName,
                lastName,
                city,
                roles,
                dayRate: dayRate || undefined,
                bio,
              }),
            });
            setSession(res.accessToken, res.user);
            toast.success("You’re on the Azantix roster");
            const profile = await api<Mine>("/api/v1/crew/me");
            setMine(profile);
            setMode("roster");
          } catch (err) {
            toast.error((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name">
            <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
          </Field>
          <Field label="Last name">
            <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </Field>
        </div>
        <Field label="City">
          <Input value={city} onChange={(e) => setCity(e.target.value)} required />
        </Field>
        <fieldset className="space-y-2">
          <legend className="text-xs uppercase tracking-[0.18em] text-paper/70">Roles</legend>
          <div className="flex flex-wrap gap-3">
            {CREW_ROLES.map((role) => (
              <label key={role.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={roles.includes(role.id)} onChange={() => toggle(role.id)} />
                {role.label}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Day rate ZAR (optional)">
          <Input value={dayRate} onChange={(e) => setDayRate(e.target.value)} inputMode="decimal" placeholder="950" />
        </Field>
        <Field label="What you do">
          <Textarea value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Door lead, festival gates." />
        </Field>
        <Button disabled={busy} className="w-full">
          Register as Azantix crew
        </Button>
      </form>
    </div>
  );
}

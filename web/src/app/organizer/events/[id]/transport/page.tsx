"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, when, zar } from "@/lib/api";
import { Button, Input } from "@/components/ui";
import type { Shuttle } from "@/lib/transport";

type Report = { id: string; reason: string; createdAt: string; offerId: string; hidden: boolean; area: string };

export default function TransportPage() {
  const { id } = useParams<{ id: string }>();
  const base = `/api/v1/organizer/events/${id}`;
  const [routes, setRoutes] = useState<Shuttle[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [err, setErr] = useState("");
  const [form, setForm] = useState({ pickupPoint: "", pickupArea: "", departAt: "", returnAt: "", seats: "60", price: "80" });
  const [job, setJob] = useState({ budget: "", description: "" });

  const load = useCallback(() => {
    api<Shuttle[]>(`${base}/shuttles`).then(setRoutes).catch((e) => setErr((e as Error).message));
    api<Report[]>(`${base}/lift-reports`).then(setReports).catch(() => undefined);
  }, [base]);

  useEffect(() => {
    if (!getToken()) return setErr("Log in as the organiser to manage transport.");
    load();
  }, [load]);

  const iso = (v: string) => (v ? new Date(v).toISOString() : null);

  async function add() {
    try {
      await api(`${base}/shuttles`, {
        method: "POST",
        body: JSON.stringify({ ...form, departAt: iso(form.departAt), returnAt: iso(form.returnAt) }),
      });
      toast.success("Shuttle added");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function toggle(r: Shuttle) {
    try {
      await api(`${base}/shuttles/${r.id}`, { method: "PUT", body: JSON.stringify({ ...r, active: !r.active }) });
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function reminder(on: boolean) {
    try {
      await api(`${base}/ride-home-reminder`, { method: "PUT", body: JSON.stringify({ on }) });
      toast.success(on ? "Ride-home reminder on" : "Ride-home reminder off");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function postJob() {
    try {
      await api(`${base}/shuttle-job`, { method: "POST", body: JSON.stringify({ title: "Shuttle service", ...job }) });
      toast.success("Posted to the services marketplace. Transport operators can now bid.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (err) return <p className="card p-5 text-sm">{err}</p>;

  return (
    <div className="space-y-6">
      <Link href="/organizer" className="text-sm text-gold">← Dashboard</Link>
      <h1 className="font-display text-3xl">Transport</h1>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-xl">Shuttles</h2>
        <p className="text-sm text-paper/75">Explorers add a seat at checkout. The seat shows on their ticket and on the gate&apos;s shuttle list.</p>
        {routes.map((r) => (
          <div key={r.id} className="flex items-center justify-between text-sm">
            <span>
              {r.pickupPoint} · {when(r.departAt)} · {zar(r.price)} · {r.seats - r.seatsLeft}/{r.seats} booked
            </span>
            <Button variant="ghost" onClick={() => toggle(r)}>{r.active ? "Pause" : "Resume"}</Button>
          </div>
        ))}
        <div className="grid gap-2 sm:grid-cols-3">
          <Input placeholder="Pickup point, e.g. Bree Street taxi rank" value={form.pickupPoint} onChange={(e) => setForm({ ...form, pickupPoint: e.target.value })} />
          <Input placeholder="Area, e.g. Johannesburg CBD" value={form.pickupArea} onChange={(e) => setForm({ ...form, pickupArea: e.target.value })} />
          <Input type="datetime-local" aria-label="Leaves at" value={form.departAt} onChange={(e) => setForm({ ...form, departAt: e.target.value })} />
          <Input type="datetime-local" aria-label="Return trip (optional)" value={form.returnAt} onChange={(e) => setForm({ ...form, returnAt: e.target.value })} />
          <Input type="number" aria-label="Seats" value={form.seats} onChange={(e) => setForm({ ...form, seats: e.target.value })} />
          <Input type="number" aria-label="Price per seat (R)" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
        </div>
        <Button onClick={add}>Add shuttle</Button>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-xl">Find a transport operator</h2>
        <p className="text-sm text-paper/75">Post a shuttle brief to the services marketplace. Your pickup points go with it.</p>
        <Input type="number" placeholder="Budget (R)" value={job.budget} onChange={(e) => setJob({ ...job, budget: e.target.value })} />
        <Input placeholder="Anything operators should know" value={job.description} onChange={(e) => setJob({ ...job, description: e.target.value })} />
        <Button onClick={postJob}>Post shuttle job</Button>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-xl">Ride-home reminder</h2>
        <p className="text-sm text-paper/75">Ticket holders get one message about 45 minutes before the end, with ride links and their shuttle time.</p>
        <div className="flex gap-2">
          <Button onClick={() => reminder(true)}>Turn on</Button>
          <Button variant="ghost" onClick={() => reminder(false)}>Turn off</Button>
        </div>
      </section>

      <section className="card space-y-2 p-5">
        <h2 className="font-display text-xl">Lift-share reports</h2>
        {!reports.length && <p className="text-sm text-paper/75">No reports.</p>}
        {reports.map((r) => (
          <p key={r.id} className="text-sm">
            {r.area}: {r.reason} {r.hidden && <span className="text-gold">(hidden)</span>}
          </p>
        ))}
      </section>
    </div>
  );
}

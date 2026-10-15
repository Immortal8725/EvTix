"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Manage, SOCIETY_STATUS, shortDate } from "@/lib/campus-portal";
import { Badge, Button, Field, Select } from "@/components/ui";

/** Lead-only society page: member counts (never names) and the events the society hosts. */
export default function ManageSociety() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<Manage | null>(null);
  const [err, setErr] = useState("");
  const [pick, setPick] = useState("");

  useEffect(() => {
    api<Manage>(`/api/v1/campus/societies/${id}/manage`).then(setD).catch((e) => setErr(e.message));
  }, [id]);

  async function host(eventId: string, link: boolean) {
    try {
      setD(await api<Manage>(`/api/v1/campus/societies/${id}/events/${eventId}`, { method: link ? "PUT" : "DELETE" }));
      setPick("");
      toast.success(link ? "Event added to the society" : "Event removed from the society");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (err) return <div className="card mx-auto max-w-lg p-5"><p>{err}</p><Link href="/campus/societies" className="text-gold">Back to societies</Link></div>;
  if (!d) return <p>Loading…</p>;

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <Link href="/campus/societies" className="text-sm text-gold">← Societies</Link>
        <p className="mt-3 text-xs uppercase tracking-[0.2em] text-gold">{d.campus}</p>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-5xl">{d.name}</h1>
          <Badge tone={d.status === "approved" ? "moss" : d.status === "pending" ? "gold" : "danger"}>{SOCIETY_STATUS[d.status] ?? d.status}</Badge>
        </div>
        {d.reason && <p className="mt-2 text-danger">{d.reason}</p>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="card p-4"><p className="text-xs uppercase tracking-[0.15em] text-paper/60">Members</p><p className="font-display text-3xl">{d.members}</p></div>
        <div className="card p-4"><p className="text-xs uppercase tracking-[0.15em] text-paper/60">Joined in the last 30 days</p><p className="font-display text-3xl">{d.joinedLast30Days}</p></div>
      </div>
      <p className="text-sm text-paper/60">For privacy you see how many people joined, not who they are.</p>

      <section className="space-y-3">
        <h2 className="text-xs uppercase tracking-[0.2em] text-paper/60">Society events</h2>
        {!d.events.length && <p className="text-paper/60">No events yet.</p>}
        {d.events.map((e) => (
          <div key={e.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">{e.title}</p>
              <p className="text-xs text-paper/60">{shortDate(e.startDateTime)} · {e.tickets} tickets · {e.memberTickets} bought by members</p>
            </div>
            <Button variant="ghost" onClick={() => host(e.id, false)}>Remove</Button>
          </div>
        ))}
        {d.status === "approved" && (
          d.hostable.length ? (
            <div className="card flex flex-wrap items-end gap-3 p-4">
              <div className="min-w-[16rem] flex-1">
                <Field label="Host one of your events">
                  <Select value={pick} onChange={(e) => setPick(e.target.value)}>
                    <option value="">Choose an event</option>
                    {d.hostable.map((e) => <option key={e.id} value={e.id}>{e.title} · {shortDate(e.startDateTime)}</option>)}
                  </Select>
                </Field>
              </div>
              <Button disabled={!pick} onClick={() => host(pick, true)}>Add to society</Button>
            </div>
          ) : (
            <p className="text-sm text-paper/60">To host an event, create it as an organiser first. <Link href="/organizer" className="text-gold">Organiser tools →</Link></p>
          )
        )}
      </section>
    </div>
  );
}

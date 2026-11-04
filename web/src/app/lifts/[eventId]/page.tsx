"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { Button, Input } from "@/components/ui";
import type { LiftMatch, Lifts } from "@/lib/transport";

export default function LiftsPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const [data, setData] = useState<Lifts | null>(null);
  const [kind, setKind] = useState<"driver" | "rider">("rider");
  const [area, setArea] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    api<Lifts>(`/api/v1/events/${eventId}/lifts`).then(setData).catch((e) => setErr((e as Error).message));
  }, [eventId]);
  useEffect(() => {
    if (!getToken()) return setErr("Log in with the account that holds your ticket.");
    load();
  }, [load]);

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) toast.success(ok);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  async function report(m: LiftMatch) {
    const reason = window.prompt(`What went wrong with ${m.firstName}?`);
    if (!reason) return;
    await run(() => api(`/api/v1/lifts/${m.id}/report`, { method: "POST", body: JSON.stringify({ reason }) }), "Thanks. We've hidden them from you.");
  }

  if (err) return <p className="card p-5 text-sm">{err}</p>;
  if (!data) return null;
  const joined = Boolean(data.mine.id);

  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="font-display text-3xl">Share a lift</h1>
      <p className="text-sm text-paper/75">
        Only ticket holders for this event can see you. Your number stays hidden (082 *** **67) until you both accept. We delete lift
        details 7 days after the event. Meet in public, and report anyone who makes you uncomfortable.
      </p>
      {!joined ? (
        <div className="card space-y-2 p-4">
          <div className="flex gap-2">
            <Button variant={kind === "rider" ? undefined : "ghost"} onClick={() => setKind("rider")}>I need a lift</Button>
            <Button variant={kind === "driver" ? undefined : "ghost"} onClick={() => setKind("driver")}>I can give a lift</Button>
          </div>
          <Input placeholder="Your area or suburb" value={area} onChange={(e) => setArea(e.target.value)} />
          <Button onClick={() => run(() => api(`/api/v1/events/${eventId}/lifts/me`, { method: "PUT", body: JSON.stringify({ kind, area }) }))}>
            Opt in
          </Button>
        </div>
      ) : (
        <div className="card flex items-center justify-between p-4 text-sm">
          <span>{data.mine.kind === "driver" ? "Offering" : "Looking for"} a lift · {data.mine.area}</span>
          <Button variant="ghost" onClick={() => run(() => api(`/api/v1/events/${eventId}/lifts/me`, { method: "DELETE" }), "You've opted out")}>
            Opt out
          </Button>
        </div>
      )}
      {data.requests.map((r) => (
        <div key={r.id} className="card flex items-center justify-between p-4 text-sm">
          <span>{r.firstName} ({r.area}) wants to share</span>
          <span className="flex gap-2">
            <Button onClick={() => run(() => api(`/api/v1/lift-requests/${r.id}`, { method: "POST", body: JSON.stringify({ accept: true }) }))}>Accept</Button>
            <Button variant="ghost" onClick={() => run(() => api(`/api/v1/lift-requests/${r.id}`, { method: "POST", body: JSON.stringify({ accept: false }) }))}>Decline</Button>
          </span>
        </div>
      ))}
      {joined && !data.matches.length && <p className="text-sm text-paper/75">No matches in your area yet. Check again closer to the day.</p>}
      {data.matches.map((m) => (
        <div key={m.id} className="card space-y-1 p-4 text-sm">
          <p className="font-semibold">{m.firstName} · {m.kind === "driver" ? `offers ${m.seats} seat${m.seats === 1 ? "" : "s"}` : "needs a lift"}</p>
          <p className="font-mono">{m.status === "accepted" ? <a href={`tel:${m.phone}`}>{m.phone}</a> : m.phone}</p>
          <div className="flex gap-3">
            {m.status === "none" && (
              <Button onClick={() => run(() => api(`/api/v1/lifts/${m.id}/request`, { method: "POST" }), "Request sent")}>Ask to share</Button>
            )}
            {m.status === "pending" && <span className="text-xs opacity-75">Waiting for them</span>}
            <button type="button" className="text-xs text-red-300 underline" onClick={() => report(m)}>Report</button>
          </div>
        </div>
      ))}
    </div>
  );
}

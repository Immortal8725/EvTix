"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button, Field, Input } from "@/components/ui";
import { api, when, zar } from "@/lib/api";
import { postponeProblems } from "@/lib/refunds";

export default function ChangeEvent() {
  const { id } = useParams<{ id: string }>();
  const [newStart, setNewStart] = useState("");
  const [reason, setReason] = useState("");
  const [done, setDone] = useState("");

  async function postpone() {
    const p = postponeProblems(newStart, reason);
    if (p.length) return toast.error(p[0]);
    try {
      const r = await api<{ refundWindowUntil: string; buyersTold: number }>(`/api/v1/organizer/events/${id}/postpone`, {
        method: "POST",
        body: JSON.stringify({ newStart: new Date(newStart).toISOString(), reason }),
      });
      setDone(`Moved. ${r.buyersTold} buyer(s) told. They can take a full refund until ${when(r.refundWindowUntil)}.`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function cancel() {
    if (!reason.trim()) return toast.error("Tell buyers why it is cancelled");
    if (!window.confirm("Cancel this event? Every buyer gets a full refund, fees included, and your payouts pause.")) return;
    try {
      const r = await api<{ ordersRefunded: number; cashRefunded: number; refundsDueBy: string }>(`/api/v1/organizer/events/${id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      setDone(`Cancelled. ${r.ordersRefunded} order(s), ${zar(r.cashRefunded)} refunded, due by ${when(r.refundsDueBy)}.`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <Link href="/organizer" className="text-sm text-gold">← Organiser</Link>
      <h1 className="font-display text-4xl">Move or cancel</h1>
      <p className="text-paper/70">
        Azantix refund guarantee: cancelled means every buyer is refunded in full, automatically. Moved means tickets stay valid and buyers may take
        a full refund for 14 days.
      </p>
      {done && <p role="status" className="card p-4 text-moss">{done}</p>}
      <Field label="Why (buyers see this)">
        <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
      </Field>
      <Field label="New date and time (to move it)">
        <Input type="datetime-local" value={newStart} onChange={(e) => setNewStart(e.target.value)} />
      </Field>
      <div className="flex flex-col gap-2">
        <Button onClick={postpone}>Move the event</Button>
        <Button variant="ghost" onClick={cancel}>Cancel the event and refund everyone</Button>
      </div>
    </div>
  );
}

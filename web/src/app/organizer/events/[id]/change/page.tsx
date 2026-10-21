"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button, Field, Input } from "@/components/ui";
import { api, when, zar } from "@/lib/api";
import { postponeProblems } from "@/lib/refunds";
import { markupProblem, resaleCapText } from "@/lib/resale";

export default function ChangeEvent() {
  const { id } = useParams<{ id: string }>();
  const [newStart, setNewStart] = useState("");
  const [reason, setReason] = useState("");
  const [done, setDone] = useState("");
  const [markup, setMarkup] = useState("0");

  async function saveResale() {
    const p = markupProblem(markup);
    if (p) return toast.error(p);
    try {
      await api(`/api/v1/organizer/events/${id}/resale-policy`, { method: "PUT", body: JSON.stringify({ maxMarkupPct: Number(markup) }) });
      toast.success(resaleCapText(100, Number(markup)) + " on a R100 ticket");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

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
      <section aria-labelledby="resale-h" className="card space-y-3 p-5">
        <h2 id="resale-h" className="font-display text-2xl">Fan resale</h2>
        <p className="text-sm text-paper/70">Fans can resell tickets they cannot use. Face value is the default; you may allow up to 10% above face.</p>
        <Field label="Most above face value (%)">
          <Input type="number" min={0} max={10} step={0.5} value={markup} onChange={(e) => setMarkup(e.target.value)} />
        </Field>
        <Button onClick={saveResale}>Save resale rule</Button>
      </section>
    </div>
  );
}

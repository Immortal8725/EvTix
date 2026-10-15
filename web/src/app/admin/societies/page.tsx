"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { AdminSociety, needsReason, SOCIETY_STATUS, societyActions, shortDate } from "@/lib/campus-portal";
import { Badge, Button, Field, Input } from "@/components/ui";

const LABEL: Record<string, string> = { approve: "Approve", reject: "Reject", suspend: "Suspend", restore: "Restore" };
const TABS = ["pending", "approved", "suspended", "rejected", "all"];

/** Admins approve student societies. The server re-checks the admin role and audits every decision. */
export default function SocietiesAdmin() {
  const [tab, setTab] = useState("pending");
  const [rows, setRows] = useState<AdminSociety[] | null>(null);
  const [ask, setAsk] = useState<{ id: string; action: string } | null>(null);
  const [reason, setReason] = useState("");

  useEffect(() => {
    setRows(null);
    api<{ societies: AdminSociety[] }>(`/api/v1/admin/societies?status=${tab}`).then((d) => setRows(d.societies)).catch((e) => toast.error(e.message));
  }, [tab]);

  async function act(id: string, action: string, body: object = {}) {
    try {
      await api(`/api/v1/admin/societies/${id}/${action}`, { method: "PUT", body: JSON.stringify(body) });
      toast.success({ approve: "Approved", reject: "Rejected", suspend: "Suspended", restore: "Restored" }[action] ?? "Saved");
      setAsk(null);
      setReason("");
      const d = await api<{ societies: AdminSociety[] }>(`/api/v1/admin/societies?status=${tab}`);
      setRows(d.societies);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl">Student societies</h1>
        <p className="text-paper/60">Check new societies before students can join them. A reason is required to reject or suspend; the student sees it.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={`rounded-full border px-3 py-1 text-sm ${tab === t ? "border-gold text-gold" : "border-line text-paper/70"}`}>
            {t === "all" ? "All" : SOCIETY_STATUS[t]}
          </button>
        ))}
      </div>
      {!rows ? <p>Loading…</p> : !rows.length ? <p className="text-paper/60">Nothing here.</p> : null}
      {rows?.map((s) => (
        <div key={s.id} className="card space-y-3 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{s.name} · {s.campus}</p>
              {s.about && <p className="text-sm text-paper/70">{s.about}</p>}
              <p className="text-xs text-paper/60">Lead {s.lead || "—"} · {s.members} members · sent {shortDate(s.createdAt)}</p>
              {s.reason && <p className="text-sm text-danger">{s.reason}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {s.endorsed && <Badge tone="moss">Ambassador endorsed</Badge>}
              <Badge tone={s.status === "approved" ? "moss" : s.status === "pending" ? "gold" : "danger"}>{SOCIETY_STATUS[s.status]}</Badge>
              {societyActions(s.status).map((a) => (
                <Button key={a} variant={needsReason(a) ? "ghost" : "gold"} onClick={() => (needsReason(a) ? setAsk({ id: s.id, action: a }) : act(s.id, a))}>{LABEL[a]}</Button>
              ))}
            </div>
          </div>
          {ask?.id === s.id && (
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[18rem] flex-1">
                <Field label="Reason (the student sees this)"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What they need to fix" maxLength={300} /></Field>
              </div>
              <Button variant="ember" disabled={reason.trim().length < 5} onClick={() => act(s.id, ask.action, { reason })}>{LABEL[ask.action]}</Button>
              <Button variant="ghost" onClick={() => setAsk(null)}>Cancel</Button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

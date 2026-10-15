"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Badge, Button, Input } from "@/components/ui";

type Row = { id: string; status: string; requestedAt: string; processedAt?: string; note?: string; reason?: string; firstName?: string; phone: string; roles?: string; blockers?: string[] };
type Data = { requests: Row[]; pending: number };

/** Super admin only. The API re-checks the role in the database and audits each decision. */
export default function DeletionsAdmin() {
  const [d, setD] = useState<Data | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const load = () => api<Data>("/api/v1/super/deletion-requests").then(setD).catch((e) => toast.error(e.message));
  useEffect(() => { load(); }, []);

  async function decide(id: string, action: "process" | "reject") {
    if (action === "process" && !window.confirm("Anonymise this person now? This cannot be undone.")) return;
    try {
      await api(`/api/v1/super/deletion-requests/${id}/${action}`, { method: "PUT", body: JSON.stringify({ note: notes[id] || "" }) });
      toast.success(action === "process" ? "Personal data removed" : "Request declined");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (!d) return <p>Loading…</p>;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl">Data deletion</h1>
        <p className="text-paper/60">
          POPIA requests. Processing removes the person&apos;s details everywhere and closes the account; orders, payments and payouts are kept without a name. {d.pending} open.
        </p>
      </div>
      {d.requests.length === 0 && <p className="text-paper/60">No requests yet.</p>}
      {d.requests.map((r) => (
        <div key={r.id} className="card space-y-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">{r.firstName || "—"} · {r.phone} <span className="text-xs text-paper/50">{r.roles}</span></p>
            <Badge tone={r.status === "pending" ? "gold" : r.status === "processed" ? "moss" : "mute"}>{r.status}</Badge>
          </div>
          <p className="text-xs text-paper/60">Asked {new Date(r.requestedAt).toLocaleString("en-ZA")}{r.reason ? ` · “${r.reason}”` : ""}</p>
          {r.note && <p className="text-sm">Note: {r.note}</p>}
          {r.status === "pending" && (
            <>
              {r.blockers && r.blockers.length > 0 ? (
                <ul className="list-disc pl-5 text-sm text-ember">{r.blockers.map((b) => <li key={b}>{b}</li>)}</ul>
              ) : (
                <p className="text-sm text-moss">Nothing outstanding. Safe to process.</p>
              )}
              <Input placeholder="Note to the person (required to decline)" value={notes[r.id] || ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
              <div className="flex gap-2">
                <Button variant="ember" disabled={!!r.blockers?.length} onClick={() => decide(r.id, "process")}>Delete their data</Button>
                <Button variant="ghost" onClick={() => decide(r.id, "reject")}>Decline</Button>
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

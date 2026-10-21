"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { BANK_TEXT, bankLabel, PAYOUT_TEXT, rand } from "@/lib/affiliate";
import { Badge, Button, Field, Input } from "@/components/ui";

type Aff = {
  id: string; name: string; phone: string; code: string; status: string; sharePct: number; clicks: number;
  bankStatus: string; bankName?: string; holder?: string; account?: string; hasRole: boolean; orders: number; earned: number; paid: number;
};
type Pay = { id: string; amount: number; status: string; reason?: string; bankReference?: string; requestedAt: string; name: string; bankStatus: string; lines: number };
type Data = { affiliates: Aff[]; payouts: Pay[] };
type Ask = { kind: "bank-reject" | "hold" | "reject" | "paid"; id: string; label: string } | null;

/** Super admin only; the API re-checks the role in the database and audits every change. */
export default function AffiliatesAdmin() {
  const [d, setD] = useState<Data | null>(null);
  const [shares, setShares] = useState<Record<string, string>>({});
  const [ask, setAsk] = useState<Ask>(null);
  const [text, setText] = useState("");

  async function run(p: Promise<Data>, done: string) {
    try {
      setD(await p);
      toast.success(done);
      setAsk(null);
      setText("");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  const put = (path: string, body: object = {}) => api<Data>(path, { method: "PUT", body: JSON.stringify(body) });

  useEffect(() => {
    api<Data>("/api/v1/super/affiliates").then(setD).catch((e) => toast.error(e.message));
  }, []);

  function submitAsk() {
    if (!ask) return;
    if (ask.kind === "bank-reject") return run(put(`/api/v1/super/affiliates/${ask.id}/bank/reject`, { reason: text }), "Bank account rejected");
    if (ask.kind === "paid") return run(put(`/api/v1/super/affiliate-payouts/${ask.id}/paid`, { bankReference: text }), "Marked as paid");
    return run(put(`/api/v1/super/affiliate-payouts/${ask.id}/${ask.kind}`, { reason: text }), ask.kind === "hold" ? "Payout on hold" : "Payout rejected");
  }

  if (!d) return <p>Loading…</p>;
  const open = d.payouts.filter((p) => ["requested", "approved", "held"].includes(p.status));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-4xl">Affiliates</h1>
        <p className="text-paper/70">
          Grant or remove the affiliate role on the <a href="/admin/roles" className="text-gold">Roles</a> page. Affiliates earn a share of the booking fee, never the organiser&apos;s money.
        </p>
      </div>

      {ask && (
        <div className="card space-y-3 border-gold p-4">
          <Field label={ask.label}>
            <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={ask.kind === "paid" ? 80 : 300} autoFocus />
          </Field>
          <div className="flex gap-2">
            <Button variant={ask.kind === "paid" ? "gold" : "ember"} disabled={text.trim().length < (ask.kind === "paid" ? 4 : 5)} onClick={submitAsk}>Confirm</Button>
            <Button variant="ghost" onClick={() => setAsk(null)}>Cancel</Button>
          </div>
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-widest text-gold">Payout requests ({open.length} open)</h2>
        {!d.payouts.length && <p className="text-paper/70">No payout requests yet.</p>}
        {d.payouts.map((p) => (
          <div key={p.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">{p.name} · {rand(p.amount)}</p>
              <p className="text-sm text-paper/70">
                {new Date(p.requestedAt).toLocaleDateString("en-ZA")} · {p.lines} orders · bank {BANK_TEXT[p.bankStatus]?.toLowerCase()}
                {p.reason ? ` · ${p.reason}` : ""}{p.bankReference ? ` · ref ${p.bankReference}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={p.status === "paid" ? "moss" : p.status === "held" || p.status === "rejected" ? "danger" : "gold"}>{PAYOUT_TEXT[p.status] ?? p.status}</Badge>
              {p.status === "requested" && <Button onClick={() => run(put(`/api/v1/super/affiliate-payouts/${p.id}/approve`), "Approved")}>Approve</Button>}
              {p.status === "approved" && <Button onClick={() => setAsk({ kind: "paid", id: p.id, label: `Bank payment reference for ${p.name}` })}>Mark paid</Button>}
              {p.status === "held" && <Button onClick={() => run(put(`/api/v1/super/affiliate-payouts/${p.id}/release`), "Released")}>Release hold</Button>}
              {(p.status === "requested" || p.status === "approved") && <Button variant="ghost" onClick={() => setAsk({ kind: "hold", id: p.id, label: "Why is this on hold? (the affiliate sees this)" })}>Hold</Button>}
              {["requested", "approved", "held"].includes(p.status) && <Button variant="ghost" onClick={() => setAsk({ kind: "reject", id: p.id, label: "Why reject? (earnings go back to their balance)" })}>Reject</Button>}
            </div>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-widest text-gold">Affiliates</h2>
        {!d.affiliates.length && <p className="text-paper/70">No affiliates yet. Grant the role on the Roles page.</p>}
        {d.affiliates.map((a) => (
          <div key={a.id} className="card space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold">{a.name || a.phone} <span className="text-paper/70">· {a.code}</span></p>
                <p className="text-sm text-paper/70">{a.phone} · {a.clicks} visits · {a.orders} orders · earned {rand(a.earned)} · paid {rand(a.paid)}</p>
              </div>
              <div className="flex gap-2">
                {!a.hasRole && <Badge tone="danger">Role removed</Badge>}
                <Badge tone={a.status === "active" ? "moss" : "danger"}>{a.status === "active" ? "Active" : "Paused"}</Badge>
              </div>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Share of booking fee (%)">
                <Input className="w-28" value={shares[a.id] ?? String(a.sharePct)} onChange={(e) => setShares({ ...shares, [a.id]: e.target.value })} />
              </Field>
              <Button variant="ghost" onClick={() => run(put(`/api/v1/super/affiliates/${a.id}`, { sharePct: shares[a.id] ?? a.sharePct }), "Share saved")}>Save share</Button>
              <Button variant="ghost" onClick={() => run(put(`/api/v1/super/affiliates/${a.id}`, { status: a.status === "active" ? "paused" : "active" }), a.status === "active" ? "Paused" : "Resumed")}>
                {a.status === "active" ? "Pause" : "Resume"}
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>Bank: {BANK_TEXT[a.bankStatus] ?? a.bankStatus}{a.account ? ` · ${a.holder} · ${bankLabel(a.bankName)} · ${a.account}` : ""}</span>
              {a.bankStatus === "pending_check" && (
                <>
                  <Button onClick={() => run(put(`/api/v1/super/affiliates/${a.id}/bank/verify`), "Bank verified")}>Verify</Button>
                  <Button variant="ghost" onClick={() => setAsk({ kind: "bank-reject", id: a.id, label: "Why reject this bank account? (the affiliate sees this)" })}>Reject</Button>
                </>
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

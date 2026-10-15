"use client";

import { useState } from "react";
import { toast } from "sonner";
import { askText } from "@/components/dialog";
import { Badge, Button, Select } from "@/components/ui";
import { api, when, zar } from "@/lib/api";
import { adminAction, useAdmin } from "@/lib/admin";

type Payout = { id: string; organiser: string; amount: number; eventTitle?: string; scheduledFor?: string; status: string; holdReason?: string; bankStatus?: string };
type Bank = { id: string; organiser: string; bankName: string; branchCode: string; accountType: string; holder: string; account: string; status: string; updatedAt?: string };
type Batch = { id: string; reference: string; status: string; provider: string; count: number; total: number; createdAt?: string; exportedAt?: string; completedAt?: string };
type Ready = { ready: { count: number; amount: number }; blockedByBank: { count: number; amount: number }; banksToCheck: number; providerLive: boolean; provider: string };

const BANK_TONE: Record<string, "moss" | "danger" | "mute" | "gold"> = { verified: "moss", rejected: "danger", pending_check: "gold", missing: "mute" };
const BATCH_TONE: Record<string, "moss" | "danger" | "mute" | "gold"> = { paid: "moss", cancelled: "mute", exported: "gold", draft: "mute", submitted: "gold" };

/** Super admin only (API: hasRole SUPER_ADMIN). No money moves from here unless a payout provider is switched on. */
export default function Payouts() {
  const [status, setStatus] = useState("pending");
  const q = useAdmin<{ payouts: Payout[] }>(`/api/v1/super/payouts?status=${status}`);
  const banks = useAdmin<{ banks: Bank[] }>("/api/v1/super/banks");
  const batches = useAdmin<{ batches: Batch[] }>("/api/v1/super/payouts/batches");
  const ready = useAdmin<Ready>("/api/v1/super/payouts/readiness");
  const reloadAll = () => {
    q.reload();
    banks.reload();
    batches.reload();
    ready.reload();
  };
  const rows = q.data?.payouts ?? [];
  const total = rows.reduce((s, p) => s + Number(p.amount ?? 0), 0);
  const r = ready.data;

  async function exportBatch(b: Batch) {
    try {
      const d = await api<{ filename: string; csv: string }>(`/api/v1/super/payouts/batches/${b.id}/export`, { method: "POST", body: "{}" });
      const url = URL.createObjectURL(new Blob([d.csv], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = d.filename;
      a.click();
      URL.revokeObjectURL(url);
      reloadAll();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-8">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Ready to batch", `${r?.ready.count ?? 0} · ${zar(r?.ready.amount)}`],
          ["Waiting on bank checks", `${r?.blockedByBank.count ?? 0} · ${zar(r?.blockedByBank.amount)}`],
          ["Bank details to check", `${r?.banksToCheck ?? 0}`],
          ["Payout provider", r?.providerLive ? "Live" : "Off: export for the bank"],
        ].map(([l, v]) => (
          <div key={l} className="card p-4">
            <p className="text-xs uppercase tracking-wide text-paper/55">{l}</p>
            <p className="mt-1 font-display text-xl">{v}</p>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl">Batches</h2>
          <Button disabled={!r?.ready.count} onClick={async () => (await adminAction("POST", "/api/v1/super/payouts/batches", {}, "Batch created")) && reloadAll()}>
            Create batch from approved payouts
          </Button>
        </div>
        <p className="text-sm text-paper/60">
          A batch only takes approved payouts that are due and whose organiser&apos;s bank details are verified. Export the CSV, pay it from the bank,
          then confirm with the bank&apos;s reference.
        </p>
        {batches.data && !batches.data.batches.length && <p className="text-paper/60">No batches yet.</p>}
        {(batches.data?.batches ?? []).map((b) => (
          <div key={b.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">
                {b.reference} · {b.count} payout{b.count === 1 ? "" : "s"} · {zar(b.total)}
              </p>
              <p className="text-sm text-paper/60">
                Created {when(b.createdAt)}
                {b.exportedAt ? ` · exported ${when(b.exportedAt)}` : ""}
                {b.completedAt ? ` · closed ${when(b.completedAt)}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={BATCH_TONE[b.status] ?? "mute"}>{b.status}</Badge>
              {(b.status === "draft" || b.status === "exported") && (
                <>
                  <Button variant="ghost" onClick={() => exportBatch(b)}>
                    {b.status === "draft" ? "Export CSV" : "Export again"}
                  </Button>
                  {r?.providerLive && (
                    <Button onClick={async () => (await adminAction("POST", `/api/v1/super/payouts/batches/${b.id}/submit`, {}, "Sent to the payout provider")) && reloadAll()}>
                      Send to provider
                    </Button>
                  )}
                  {b.status === "exported" && (
                    <Button
                      onClick={async () => {
                        const ref = await askText(`Confirm ${b.reference} was paid`, {
                          label: "The bank's payment reference",
                          confirmLabel: "Confirm paid",
                        });
                        if (ref && (await adminAction("POST", `/api/v1/super/payouts/batches/${b.id}/confirm-paid`, { bankReference: ref }, "Batch confirmed as paid")))
                          reloadAll();
                      }}
                    >
                      Confirm paid
                    </Button>
                  )}
                  <Button variant="ember" onClick={async () => (await adminAction("POST", `/api/v1/super/payouts/batches/${b.id}/cancel`, {}, "Batch cancelled")) && reloadAll()}>
                    Cancel
                  </Button>
                </>
              )}
            </div>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl">Bank details to check</h2>
        <p className="text-sm text-paper/60">Check against the organiser&apos;s bank confirmation letter. Only the last four digits are shown here.</p>
        {banks.data && !banks.data.banks.length && <p className="text-paper/60">Nothing waiting.</p>}
        {(banks.data?.banks ?? []).map((b) => (
          <div key={b.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">{b.organiser}</p>
              <p className="text-sm text-paper/60">
                {b.holder} · {b.bankName} {b.branchCode} · {b.accountType} {b.account} · updated {when(b.updatedAt)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={BANK_TONE[b.status] ?? "mute"}>{b.status.replace("_", " ")}</Badge>
              <Button onClick={async () => (await adminAction("PUT", `/api/v1/super/banks/${b.id}/verify`, {}, "Bank details verified")) && reloadAll()}>Verify</Button>
              <Button
                variant="ember"
                onClick={async () => {
                  const reason = await askText(`Reject ${b.organiser}'s bank details?`, { label: "Reason (the organiser sees this)", multiline: true, confirmLabel: "Reject", danger: true });
                  if (reason && (await adminAction("PUT", `/api/v1/super/banks/${b.id}/reject`, { reason }, "Bank details rejected"))) reloadAll();
                }}
              >
                Reject
              </Button>
            </div>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl">Payouts</h2>
          <div className="w-44">
            <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Payout status">
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="held">Held</option>
              <option value="batched">In a batch</option>
              <option value="paid">Paid</option>
              <option value="all">All</option>
            </Select>
          </div>
        </div>
        <p className="text-sm text-paper/60">
          {rows.length} payout{rows.length === 1 ? "" : "s"} · {zar(total)}
        </p>
        {rows.map((p) => (
          <div key={p.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">
                {p.organiser} · {zar(p.amount)}
              </p>
              <p className="text-sm text-paper/60">
                {p.eventTitle ?? ""} · Due {when(p.scheduledFor)}
                {p.bankStatus && p.bankStatus !== "verified" ? ` · bank ${p.bankStatus.replace("_", " ")}` : ""}
                {p.holdReason ? ` · held: ${p.holdReason}` : ""}
              </p>
            </div>
            {p.status === "pending" ? (
              <div className="flex gap-2">
                <Button onClick={async () => (await adminAction("PUT", `/api/v1/super/payouts/${p.id}/approve`, {}, "Payout approved")) && reloadAll()}>Approve</Button>
                <Button
                  variant="ember"
                  onClick={async () => {
                    const reason = await askText("Hold this payout?", { label: "Reason", multiline: true, confirmLabel: "Hold", danger: true });
                    if (reason && (await adminAction("PUT", `/api/v1/super/payouts/${p.id}/hold`, { reason }, "Payout held"))) reloadAll();
                  }}
                >
                  Hold
                </Button>
              </div>
            ) : p.status === "held" ? (
              <Button variant="ghost" onClick={async () => (await adminAction("PUT", `/api/v1/super/payouts/${p.id}/release`, {}, "Hold released")) && reloadAll()}>
                Release hold
              </Button>
            ) : (
              <Badge tone="mute">{p.status}</Badge>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}

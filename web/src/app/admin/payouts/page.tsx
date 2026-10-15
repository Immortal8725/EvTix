"use client";

import { useState } from "react";
import { Badge, Button, Select } from "@/components/ui";
import { when, zar } from "@/lib/api";
import { adminAction, useAdmin } from "@/lib/admin";

type Payout = { id: string; organiser: string; amount: number; eventTitle?: string; scheduledFor?: string; status: string };

/** Super admin only. Approving changes the status; no money is moved from here yet. */
export default function Payouts() {
  const [status, setStatus] = useState("pending");
  const { data, reload } = useAdmin<{ payouts: Payout[] }>(`/api/v1/super/payouts?status=${status}`);
  const rows = data?.payouts ?? [];
  const total = rows.reduce((s, p) => s + Number(p.amount ?? 0), 0);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl">Payouts</h2>
        <div className="w-44">
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Payout status">
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="held">Held</option>
            <option value="paid">Paid</option>
          </Select>
        </div>
      </div>
      <p className="text-sm text-paper/60">
        {rows.length} payout{rows.length === 1 ? "" : "s"} · {zar(total)}. Approving marks a payout ready; the bank transfer is still done outside Azantix.
      </p>
      {rows.map((p) => (
        <div key={p.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-semibold">
              {p.organiser} · {zar(p.amount)}
            </p>
            <p className="text-sm text-paper/60">
              {p.eventTitle ?? ""} · Due {when(p.scheduledFor)}
            </p>
          </div>
          {p.status === "pending" ? (
            <div className="flex gap-2">
              <Button onClick={async () => (await adminAction("PUT", `/api/v1/super/payouts/${p.id}/approve`, {}, "Payout approved")) && reload()}>Approve</Button>
              <Button
                variant="ember"
                onClick={async () => {
                  const reason = window.prompt("Why hold this payout?");
                  if (reason && (await adminAction("PUT", `/api/v1/super/payouts/${p.id}/hold`, { reason }, "Payout held"))) reload();
                }}
              >
                Hold
              </Button>
            </div>
          ) : (
            <Badge tone="mute">{p.status}</Badge>
          )}
        </div>
      ))}
    </div>
  );
}

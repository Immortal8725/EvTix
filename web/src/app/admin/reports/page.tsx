"use client";

import { Button } from "@/components/ui";
import { when } from "@/lib/api";
import { adminAction, useAdmin } from "@/lib/admin";

type Rep = { id: string; kind: string; reason: string; reporter: string; createdAt?: string };

export default function Reports() {
  const { data, reload } = useAdmin<{ reports: Rep[] }>("/api/v1/admin/reports");
  const rows = data?.reports ?? [];
  return (
    <div className="space-y-3">
      <h2 className="font-display text-2xl">Open reports</h2>
      {data && !rows.length && <p className="text-paper/60">No open reports.</p>}
      {rows.map((r) => (
        <div key={r.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-gold">{r.kind}</p>
            <p>{r.reason}</p>
            <p className="text-sm text-paper/55">
              From {r.reporter} · {when(r.createdAt)}
            </p>
          </div>
          <Button
            onClick={async () => {
              const note = window.prompt("What did you do?");
              if (note && (await adminAction("PUT", `/api/v1/admin/reports/${r.id}/resolve`, { outcome: "resolved", resolution: note }, "Report resolved"))) reload();
            }}
          >
            Resolve
          </Button>
        </div>
      ))}
    </div>
  );
}

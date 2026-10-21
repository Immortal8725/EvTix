"use client";

import { when } from "@/lib/api";
import { useAdmin } from "@/lib/admin";

type Entry = { id?: string; action: string; actor: string; actorRole: string; entityType: string; createdAt?: string };

export default function Audit() {
  const { data } = useAdmin<{ entries: Entry[] }>("/api/v1/super/audit?limit=200");
  const rows = data?.entries ?? [];
  return (
    <div className="space-y-3">
      <h2 className="font-display text-2xl">Audit log</h2>
      <div className="card divide-y divide-line">
        {data && !rows.length && <p className="p-4 text-paper/70">Nothing logged yet.</p>}
        {rows.map((a, i) => (
          <div key={a.id ?? i} className="flex flex-wrap justify-between gap-2 p-3 text-sm">
            <span className="font-semibold">{a.action}</span>
            <span className="text-paper/70">
              {a.actor} ({a.actorRole}) · {a.entityType} · {when(a.createdAt)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

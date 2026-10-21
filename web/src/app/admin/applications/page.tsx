"use client";

import { askText } from "@/components/dialog";
import { Button } from "@/components/ui";
import { adminAction, useAdmin } from "@/lib/admin";

type App = { id: string; businessName: string; firstName?: string; lastName?: string; phone?: string; businessType?: string };

export default function Applications() {
  const { data, reload } = useAdmin<{ applications: App[] }>("/api/v1/admin/applications");
  const rows = data?.applications ?? [];
  return (
    <div className="space-y-3">
      <h2 className="font-display text-2xl">Organiser applications</h2>
      {data && !rows.length && <p className="text-paper/70">Nothing pending.</p>}
      {rows.map((o) => (
        <div key={o.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-display text-xl">{o.businessName}</p>
            <p className="text-sm text-paper/70">
              {[`${o.firstName ?? ""} ${o.lastName ?? ""}`.trim(), o.phone, o.businessType].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="flex gap-2">
            <Button onClick={async () => (await adminAction("PUT", `/api/v1/admin/applications/${o.id}/approve`, {}, "Organiser approved")) && reload()}>
              Approve
            </Button>
            <Button
              variant="ember"
              onClick={async () => {
                const reason = await askText("Reject this application?", { label: "Reason (the organiser sees this)", multiline: true, confirmLabel: "Reject", danger: true });
                if (reason && (await adminAction("PUT", `/api/v1/admin/applications/${o.id}/reject`, { reason }, "Application rejected"))) reload();
              }}
            >
              Reject
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

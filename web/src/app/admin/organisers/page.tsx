"use client";

import { askText } from "@/components/dialog";
import { Badge, Button } from "@/components/ui";
import { adminAction, useAdmin } from "@/lib/admin";

type Org = { id: string; businessName: string; status: string; suspensionReason?: string };

export default function Organisers() {
  const { data, reload } = useAdmin<{ organisers: Org[] }>("/api/v1/super/organisers");
  async function act(o: Org, action: "suspend" | "ban" | "reinstate") {
    let reason: string | null = null;
    if (action !== "reinstate") {
      reason = await askText(`${action === "ban" ? "Ban" : "Suspend"} ${o.businessName}?`, { label: "Reason", multiline: true, confirmLabel: action === "ban" ? "Ban" : "Suspend", danger: true });
      if (!reason) return;
    }
    if (await adminAction("PUT", `/api/v1/super/organisers/${o.id}/${action}`, reason ? { reason } : {}, "Organiser updated")) reload();
  }
  return (
    <div className="space-y-3">
      <h2 className="font-display text-2xl">Organisers</h2>
      {(data?.organisers ?? []).map((o) => (
        <div key={o.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-semibold">{o.businessName}</p>
            {o.suspensionReason && <p className="text-sm text-paper/70">{o.suspensionReason}</p>}
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={o.status === "approved" ? "moss" : o.status === "banned" ? "danger" : "mute"}>{o.status.replace("_", " ")}</Badge>
            {o.status === "suspended" || o.status === "banned" ? (
              <Button variant="ghost" onClick={() => act(o, "reinstate")}>Reinstate</Button>
            ) : (
              <>
                <Button variant="ghost" onClick={() => act(o, "suspend")}>Suspend</Button>
                <Button variant="ember" onClick={() => act(o, "ban")}>Ban</Button>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

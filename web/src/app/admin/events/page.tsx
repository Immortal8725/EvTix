"use client";

import { askText } from "@/components/dialog";
import { Badge, Button } from "@/components/ui";
import { adminAction, useAdmin } from "@/lib/admin";

type Ev = { id: string; title: string; status: string; organiser: string; city: string; ticketsIssued: number };

export default function Events() {
  const { data, reload } = useAdmin<{ events: Ev[] }>("/api/v1/admin/events");
  const rows = data?.events ?? [];
  return (
    <div className="space-y-3">
      <h2 className="font-display text-2xl">Events</h2>
      {data && !rows.length && <p className="text-paper/70">No events.</p>}
      {rows.map((e) => (
        <div key={e.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-semibold">{e.title}</p>
            <p className="text-sm text-paper/70">
              {e.organiser} · {e.city} · {e.ticketsIssued ?? 0} tickets
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={e.status === "taken_down" ? "danger" : "mute"}>{e.status.replace("_", " ")}</Badge>
            {e.status === "taken_down" ? (
              <Button onClick={async () => (await adminAction("PUT", `/api/v1/admin/events/${e.id}/restore`, {}, "Event restored")) && reload()}>Restore</Button>
            ) : (
              <Button
                variant="ember"
                onClick={async () => {
                  const reason = await askText(`Take down "${e.title}"?`, { label: "Reason", multiline: true, confirmLabel: "Take down", danger: true });
                  if (reason && (await adminAction("PUT", `/api/v1/admin/events/${e.id}/takedown`, { reason }, "Event taken down"))) reload();
                }}
              >
                Take down
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

"use client";

import { askText } from "@/components/dialog";
import { Badge, Button } from "@/components/ui";
import { adminAction, useAdmin } from "@/lib/admin";
import { featuredUntilIso } from "@/lib/hero";

type Ev = { id: string; title: string; status: string; organiser: string; city: string; ticketsIssued: number; featured?: boolean; featuredUntil?: string | null; featuredRank?: number };

export default function Events() {
  const { data, reload } = useAdmin<{ events: Ev[] }>("/api/v1/admin/events");
  const { data: me } = useAdmin<{ superAdmin: boolean }>("/api/v1/admin/overview");
  const rows = data?.events ?? [];
  const feature = async (e: Ev) => {
    if (e.featured) {
      if (await adminAction("PUT", `/api/v1/super/events/${e.id}/featured`, { featured: false }, "Removed from the home page")) reload();
      return;
    }
    const days = await askText(`Feature "${e.title}" on the home page for how many days? Leave empty for no end date.`, { label: "Days", confirmLabel: "Feature" });
    if (days === null || days === undefined) return;
    const n = Number(days.trim() || "0");
    if (!Number.isFinite(n) || n < 0) return;
    const featuredUntil = featuredUntilIso(n);
    if (await adminAction("PUT", `/api/v1/super/events/${e.id}/featured`, { featured: true, featuredUntil }, "Featured on the home page")) reload();
  };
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
            {e.featured && <Badge tone="mute">featured{e.featuredUntil ? ` until ${new Date(e.featuredUntil).toLocaleDateString("en-ZA")}` : ""}</Badge>}
            <Badge tone={e.status === "taken_down" ? "danger" : "mute"}>{e.status.replace("_", " ")}</Badge>
            {me?.superAdmin && e.status === "published" && (
              <Button variant="ghost" onClick={() => feature(e)}>{e.featured ? "Unfeature" : "Feature"}</Button>
            )}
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

"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { AmbassadorRow } from "@/lib/campus-portal";
import { Badge, Button, Select } from "@/components/ui";

type Data = { ambassadors: AmbassadorRow[]; campuses: string[] };

/** Super admin only: link each ambassador to one campus, or pause them. The role itself is granted on Roles. */
export default function AmbassadorsAdmin() {
  const [d, setD] = useState<Data | null>(null);
  const [pick, setPick] = useState<Record<string, string>>({});

  useEffect(() => {
    api<Data>("/api/v1/super/ambassadors").then(setD).catch((e) => toast.error(e.message));
  }, []);

  async function save(id: string, campus: string, status: string) {
    try {
      setD(await api<Data>(`/api/v1/super/ambassadors/${id}`, { method: "PUT", body: JSON.stringify({ campus, status }) }));
      toast.success("Saved");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (!d) return <p>Loading…</p>;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl">Campus ambassadors</h1>
        <p className="text-paper/70">Grant or remove the ambassador role on the <a href="/admin/roles" className="text-gold">Roles</a> page, then link each ambassador to a campus here.</p>
      </div>
      {!d.ambassadors.length && <p className="text-paper/70">No ambassadors yet.</p>}
      {d.ambassadors.map((a) => {
        const campus = pick[a.id] ?? a.campus ?? "";
        return (
          <div key={a.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">{a.name || a.phone}</p>
              <p className="text-xs text-paper/70">{a.phone} · {a.studentsReferred} verified students brought in</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={a.status === "active" ? "moss" : a.status === "paused" ? "danger" : "gold"}>{a.status === "unassigned" ? "No campus yet" : a.status === "active" ? "Active" : "Paused"}</Badge>
              <Select value={campus} onChange={(e) => setPick({ ...pick, [a.id]: e.target.value })} className="w-40">
                <option value="">Campus</option>
                {d.campuses.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
              <Button disabled={!campus} onClick={() => save(a.id, campus, a.status === "paused" ? "paused" : "active")}>Save campus</Button>
              {a.status !== "unassigned" && (
                <Button variant="ghost" onClick={() => save(a.id, a.campus!, a.status === "active" ? "paused" : "active")}>{a.status === "active" ? "Pause" : "Resume"}</Button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { stars } from "@/lib/trust";
import { Badge, Button, Select } from "@/components/ui";

type Row = { id: string; rating: number; comment?: string; status: string; createdAt: string; name: string; eventTitle: string };

/** Super admin only. The API refuses everyone else. Hidden reviews drop off event and organiser pages. */
export default function ReviewsAdmin() {
  const [status, setStatus] = useState("all");
  const [rows, setRows] = useState<Row[] | null>(null);
  const load = () => api<Row[]>(`/api/v1/admin/reviews?status=${status}`).then(setRows).catch((e) => toast.error(e.message));
  useEffect(() => { load(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  async function set(id: string, next: "visible" | "hidden") {
    try {
      await api(`/api/v1/admin/reviews/${id}`, { method: "PATCH", body: JSON.stringify({ status: next }) });
      toast.success(next === "hidden" ? "Review hidden" : "Review shown again");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Reviews</h1>
          <p className="text-paper/70">Hide reviews with abuse, personal details or spam. Hiding keeps them on record.</p>
        </div>
        <label className="text-sm">
          Show{" "}
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter reviews">
            <option value="all">All</option>
            <option value="visible">Visible</option>
            <option value="hidden">Hidden</option>
          </Select>
        </label>
      </div>
      {!rows ? <p>Loading…</p> : rows.length === 0 && <p className="text-paper/70">No reviews yet.</p>}
      {rows?.map((r) => (
        <div key={r.id} className="card space-y-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">
              <span className="text-gold-2" aria-label={`${r.rating} out of 5`}>{stars(r.rating)}</span> {r.name} · {r.eventTitle}
            </p>
            <Badge tone={r.status === "visible" ? "moss" : "mute"}>{r.status === "visible" ? "Visible" : "Hidden"}</Badge>
          </div>
          {r.comment && <p className="whitespace-pre-wrap text-paper/85">{r.comment}</p>}
          <p className="text-xs text-paper/70">{new Date(r.createdAt).toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg" })}</p>
          {r.status === "visible" ? (
            <Button variant="ghost" onClick={() => set(r.id, "hidden")}>Hide</Button>
          ) : (
            <Button variant="ghost" onClick={() => set(r.id, "visible")}>Show again</Button>
          )}
        </div>
      ))}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { SUPPORT_STATUS, SUPPORT_TOPICS } from "@/lib/trust";
import { Badge, Button, Input, Select } from "@/components/ui";

type Row = {
  id: string;
  name: string;
  contact: string;
  topic: string;
  message: string;
  status: string;
  adminNote?: string;
  createdAt: string;
  eventTitle?: string;
};

const tone = (s: string) => (s === "open" ? "gold" : s === "in_progress" ? "ember" : s === "resolved" ? "moss" : "mute") as "gold" | "ember" | "moss" | "mute";

/** Super admin only. Requests from the Help centre form, with a status the team moves along. */
export default function SupportRequestsAdmin() {
  const [filter, setFilter] = useState("open");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [edits, setEdits] = useState<Record<string, { status: string; note: string }>>({});
  const load = () => api<Row[]>(`/api/v1/admin/support-requests?status=${filter}`).then(setRows).catch((e) => toast.error(e.message));
  useEffect(() => { load(); }, [filter]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(r: Row) {
    const e = edits[r.id] || { status: r.status, note: r.adminNote || "" };
    try {
      await api(`/api/v1/admin/support-requests/${r.id}`, { method: "PATCH", body: JSON.stringify(e) });
      toast.success(`Marked ${SUPPORT_STATUS[e.status].toLowerCase()}`);
      load();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Support requests</h1>
          <p className="text-paper/70">From the Help centre. Reply on the contact given, then update the status.</p>
        </div>
        <Select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by status">
          <option value="all">All</option>
          {Object.entries(SUPPORT_STATUS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </Select>
      </div>
      {!rows ? <p>Loading…</p> : rows.length === 0 && <p className="text-paper/70">Nothing here.</p>}
      {rows?.map((r) => {
        const e = edits[r.id] || { status: r.status, note: r.adminNote || "" };
        return (
          <div key={r.id} className="card space-y-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">
                AZS-{r.id.slice(0, 8).toUpperCase()} · {r.name} · {r.contact}
              </p>
              <Badge tone={tone(r.status)}>{SUPPORT_STATUS[r.status] || r.status}</Badge>
            </div>
            <p className="text-xs text-paper/70">
              {SUPPORT_TOPICS.find((t) => t.id === r.topic)?.label || r.topic}
              {r.eventTitle ? ` · ${r.eventTitle}` : ""} · {new Date(r.createdAt).toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg" })}
            </p>
            <p className="whitespace-pre-wrap text-paper/90">{r.message}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                aria-label="Status"
                value={e.status}
                onChange={(ev) => setEdits({ ...edits, [r.id]: { ...e, status: ev.target.value } })}
                style={{ width: 160 }}
              >
                {Object.entries(SUPPORT_STATUS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </Select>
              <Input
                aria-label="Internal note"
                placeholder="Internal note"
                value={e.note}
                onChange={(ev) => setEdits({ ...edits, [r.id]: { ...e, note: ev.target.value } })}
                style={{ flex: 1, minWidth: 200 }}
              />
              <Button onClick={() => save(r)}>Save</Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

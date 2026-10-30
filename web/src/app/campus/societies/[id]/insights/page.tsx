"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, getToken } from "@/lib/api";
import { AttendanceInsights, type Insights } from "@/components/attendance-insights";

export default function SocietyInsightsPage() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<Insights | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!getToken()) return setErr("Log in as a society lead to see insights.");
    api<Insights>(`/api/v1/campus/societies/${id}/insights`).then(setD).catch((e) => setErr((e as Error).message));
  }, [id]);
  return (
    <div className="space-y-6">
      <Link href={`/campus/societies/${id}`} className="text-sm text-gold">← Society</Link>
      <h1 className="font-display text-3xl">Society insights</h1>
      {err ? <p className="card p-5 text-sm">{err}</p> : d ? <AttendanceInsights data={d} /> : <p className="text-sm text-paper/75">Loading…</p>}
    </div>
  );
}

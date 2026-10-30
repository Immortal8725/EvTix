"use client";

type Point = { label: string; attended: number | string; rate: number | null };
export type Insights = { points: Point[]; trend: string; repeatAttendees: number | string; registered: number | string; warnings: string[]; privacy: string };

/** Totals-only attendance view, shared by organiser events and society leads. */
export function AttendanceInsights({ data }: { data: Insights }) {
  return (
    <section className="card space-y-3 p-5">
      <h2 className="font-display text-xl">Attendance insights</h2>
      <div className="grid gap-3 sm:grid-cols-3 text-sm">
        <p>Registered: <strong>{data.registered}</strong></p>
        <p>Came back 2+ times: <strong>{data.repeatAttendees}</strong></p>
        <p>Trend: <strong>{data.trend}</strong></p>
      </div>
      {data.points.length ? (
        <ul className="space-y-1">
          {data.points.map((p) => (
            <li key={p.label} className="space-y-1">
              <div className="flex justify-between text-sm"><span>{p.label}</span><span>{p.attended} in{p.rate != null ? ` · ${p.rate}%` : ""}</span></div>
              <div className="h-2 rounded bg-line/40"><div className="h-2 rounded bg-gold" style={{ width: `${p.rate ?? 0}%` }} /></div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-paper/75">No sessions have happened yet.</p>
      )}
      {data.warnings.map((w) => <p key={w} className="text-sm text-amber-300">⚠ {w}</p>)}
      <p className="text-xs text-paper/70">{data.privacy}</p>
    </section>
  );
}

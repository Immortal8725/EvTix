"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { api, getToken, when } from "@/lib/api";
import { Badge, Button } from "@/components/ui";

type Row = {
  name: string;
  studentNumber?: string;
  institution?: string;
  phone?: string;
  bookingReference: string;
  present: boolean;
  method?: string;
  checkedInAt?: string;
  flagged: boolean;
  flagReason?: string;
  sessionsAttended?: number;
  sessionsHeld?: number;
  attendancePercent?: number;
};
type SessionItem = { id: string; startsAt: string; status: string; present: number; held: boolean };
type Register = { title: string; claimed: number; present: number; flagged: number; rows: Row[]; series?: boolean; studentsOnly?: boolean; sessionId?: string | null; sessionsHeld?: number; sessions?: SessionItem[] };
type Venue = { code: string; url: string; nfcUrl: string; rotateSeconds: number; expiresAt: string };

const METHOD: Record<string, string> = {
  ticket: "Ticket scan",
  venue_qr: "Venue QR",
  nfc_tag: "NFC sticker",
  card: "Student card",
  manual: "Ticked by crew",
  id_code: "ID + code",
};

export default function AttendancePage() {
  const { id } = useParams<{ id: string }>();
  const [reg, setReg] = useState<Register | null>(null);
  const [error, setError] = useState("");
  const [venue, setVenue] = useState<Venue | null>(null);
  const [showCode, setShowCode] = useState(false);
  const [filter, setFilter] = useState<"all" | "present" | "absent" | "flagged">("all");
  const [session, setSession] = useState("");

  const load = useCallback(async () => {
    try {
      setReg(await api<Register>(`/api/v1/organizer/events/${id}/attendance${session ? `?sessionId=${session}` : ""}`));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id, session]);

  useEffect(() => {
    load();
    const i = setInterval(load, 10000);
    return () => clearInterval(i);
  }, [load]);

  // The venue code changes every 15 seconds; fetch a fresh one just after each rotation.
  useEffect(() => {
    if (!showCode) return;
    let t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const v = await api<Venue>(`/api/v1/organizer/events/${id}/venue-code`);
        setVenue(v);
        const wait = Math.max(1000, new Date(v.expiresAt).getTime() - Date.now() + 300);
        t = setTimeout(tick, wait);
      } catch (e) {
        toast.error((e as Error).message);
        setShowCode(false);
      }
    };
    tick();
    return () => clearTimeout(t);
  }, [id, showCode]);

  async function downloadCsv(summary = false) {
    const q = summary ? "?summary=true" : reg?.sessionId ? `?sessionId=${reg.sessionId}` : "";
    const res = await fetch(`/api/v1/organizer/events/${id}/attendance.csv${q}`, {
      headers: { Authorization: `Bearer ${getToken() ?? ""}` },
    });
    if (!res.ok) return toast.error("Couldn't download the register");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = summary ? `register-${id}-all-sessions.csv` : `register-${id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (error) return <p className="card p-5 text-sm">{error}</p>;
  if (!reg) return <p className="text-sm text-paper/70">Loading register…</p>;

  const rows = reg.rows.filter((r) =>
    filter === "all" ? true : filter === "present" ? r.present : filter === "absent" ? !r.present : r.flagged,
  );

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Attendance register</p>
        <h1 className="font-display text-4xl">{reg.title}</h1>
      </div>

      {reg.series && reg.sessions && (
        <div className="card flex flex-wrap items-center gap-3 p-4 text-sm">
          <label htmlFor="session" className="text-paper/70">Session</label>
          <select id="session" className="rounded-xl border border-line bg-transparent px-3 py-2" value={reg.sessionId ?? ""} onChange={(e) => setSession(e.target.value)}>
            {reg.sessions.map((x) => (
              <option key={x.id} value={x.id}>
                {when(x.startsAt)}{x.status === "cancelled" ? " (cancelled)" : x.held ? ` · ${x.present} present` : " · upcoming"}
              </option>
            ))}
          </select>
          <span className="text-paper/70">{reg.sessionsHeld ?? 0} sessions held so far</span>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <div className="card p-5">
          <p className="text-xs text-paper/70">{reg.series ? "Claimed a series pass" : "Hold a ticket"}</p>
          <p className="font-display text-5xl">{reg.claimed}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs text-paper/70">Present</p>
          <p className="font-display text-5xl text-gold">{reg.present}</p>
          <p className="text-xs text-paper/70">
            {reg.claimed ? Math.round((reg.present / reg.claimed) * 100) : 0}% of RSVPs
          </p>
        </div>
        <div className="card p-5">
          <p className="text-xs text-paper/70">Flagged for review</p>
          <p className="font-display text-5xl text-ember">{reg.flagged}</p>
          <p className="text-xs text-paper/70">Far from the venue or vague location. Never blocked.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setShowCode((v) => !v)}>{showCode ? "Hide venue code" : "Show venue check-in code"}</Button>
        <Button variant="ghost" onClick={() => downloadCsv()}>{reg.series ? "Download this session (CSV)" : "Download CSV"}</Button>
        {reg.series && <Button variant="ghost" onClick={() => downloadCsv(true)}>Download attendance % (CSV)</Button>}
      </div>

      {showCode && venue && (
        <div className="card flex flex-col items-center gap-3 p-6 text-center">
          <p className="text-sm text-paper/70">Put this on the projector. Students scan it with their phone camera or the Azantix app.</p>
          <div className="rounded-2xl bg-white p-4">
            <QRCodeSVG value={venue.url} size={320} level="M" aria-label="Venue check-in code, changes every 15 seconds" />
          </div>
          <p className="text-xs text-paper/70">A new code every {venue.rotateSeconds} seconds, so a photo sent to a friend stops working.</p>
          <details className="w-full max-w-xl text-left text-xs">
            <summary className="cursor-pointer text-gold">NFC sticker link</summary>
            <p className="mt-2 text-paper/70">
              Write this link onto an NTAG213 sticker with any NFC writer app and stick it at the door. Stickers can&apos;t
              rotate, so check-ins from far away are flagged.
            </p>
            <code className="mt-2 block break-all rounded bg-black/30 p-2">{venue.nfcUrl}</code>
          </details>
        </div>
      )}

      <div className="flex gap-2 text-sm">
        {(["all", "present", "absent", "flagged"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-full border px-3 py-1 ${filter === f ? "border-gold text-gold" : "border-line"}`}
          >
            {f[0].toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-paper/70">
            <tr>
              <th className="p-3">Name</th>
              {reg.studentsOnly ? (
                <>
                  <th className="p-3">Student no.</th>
                  <th className="p-3">Institution</th>
                </>
              ) : (
                <th className="p-3">Phone</th>
              )}
              <th className="p-3">Status</th>
              <th className="p-3">How</th>
              <th className="p-3">Time</th>
              {reg.series && <th className="p-3">Attendance</th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={(reg.series ? 7 : 6) - (reg.studentsOnly ? 0 : 1)} className="p-5 text-center text-paper/70">No one here yet.</td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.bookingReference} className="border-t border-line">
                <td className="p-3">{r.name || "—"}</td>
                {reg.studentsOnly ? (
                  <>
                    <td className="p-3">{r.studentNumber ?? "—"}</td>
                    <td className="p-3">{r.institution ?? "—"}</td>
                  </>
                ) : (
                  <td className="p-3">{r.phone ?? "—"}</td>
                )}
                <td className="p-3">
                  {r.present ? <Badge tone="moss">Present</Badge> : <Badge tone="mute">RSVP only</Badge>}{" "}
                  {r.flagged && <Badge tone="ember">{r.flagReason ?? "Flagged"}</Badge>}
                </td>
                <td className="p-3">{r.method ? METHOD[r.method] ?? r.method : "—"}</td>
                <td className="p-3">{r.checkedInAt ? when(r.checkedInAt) : "—"}</td>
                {reg.series && (
                  <td className="p-3">{r.attendancePercent ?? 0}% <span className="text-xs text-paper/70">({r.sessionsAttended ?? 0}/{r.sessionsHeld ?? 0})</span></td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

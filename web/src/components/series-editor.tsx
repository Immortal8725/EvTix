"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button, Field, Input, Select } from "@/components/ui";
import { BannerUpload } from "@/components/banner-upload";

type Session = { id: string; startsAt: string; endsAt: string; status: string; edited: boolean; note?: string | null; posterUrl?: string | null };
type Series = { repeatRule: string; repeatUntil: string | null; repeatDates: string | null; windowWeeks: number; sessions: Session[] };

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-ZA", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Johannesburg" }).format(new Date(iso));

/** Local datetime-input value in SAST for an ISO instant. */
function toLocalInput(iso: string) {
  const d = new Date(new Date(iso).getTime() + 2 * 3600 * 1000);
  return d.toISOString().slice(0, 16);
}

/**
 * Recurring events: repeat daily, weekly or on chosen dates, with an end date or no end. Sessions are created
 * 8 weeks ahead and rolled forward nightly. One free series pass covers every session.
 */
export function SeriesEditor({ eventId, dropIn = false, published = false }: { eventId: string; dropIn?: boolean; published?: boolean }) {
  const [data, setData] = useState<Series | null>(null);
  const [rule, setRule] = useState("none");
  const [until, setUntil] = useState("");
  const [dates, setDates] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [moveTo, setMoveTo] = useState("");
  const [since] = useState(() => Date.now() - 86400000);

  const load = useCallback(async () => {
    try {
      const d = await api<Series>(`/api/v1/organizer/events/${eventId}/series`);
      setData(d);
      setRule(d.repeatRule || "none");
      setUntil(d.repeatUntil || "");
      setDates(d.repeatDates || "");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, [eventId]);

  useEffect(() => { load(); }, [load]);

  async function saveRule() {
    setBusy(true);
    try {
      const body = { repeatRule: rule, repeatUntil: until || null, repeatDates: rule === "dates" ? dates.split(/[\s,]+/).filter(Boolean) : null };
      setData(await api<Series>(`/api/v1/organizer/events/${eventId}/series`, { method: "PUT", body: JSON.stringify(body) }));
      toast.success(rule === "none" ? "This is a one-off event" : "Repeat saved and sessions created");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function patch(s: Session, body: Record<string, unknown>, ok: string) {
    try {
      await api(`/api/v1/organizer/events/${eventId}/sessions/${s.id}`, { method: "PATCH", body: JSON.stringify(body) });
      toast.success(ok);
      setEditing(null);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function cancelSeries() {
    if (!confirm("Cancel every future session? Past registers are kept.")) return;
    try {
      await api(`/api/v1/organizer/events/${eventId}/series/cancel`, { method: "POST" });
      toast.success("Series cancelled from today");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function sessionPoster(s: Session, url: string) {
    if (url) return load();
    try {
      await api(`/api/v1/organizer/events/${eventId}/sessions/${s.id}/banner`, { method: "DELETE" });
      toast.success("This session uses the series poster again");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const upcoming = (data?.sessions || []).filter((s) => new Date(s.endsAt).getTime() > since);

  return (
    <div className="space-y-4" data-testid="series-editor">
      <div>
        <h2 className="font-display text-2xl">Repeats</h2>
        <p className="text-sm text-muted">{dropIn ? "No tickets or attendance pass. You can cancel or move individual upcoming dates below." : "For weekly classes, society meetings, services or exhibitions. Students claim one free series pass and the register is kept per session."}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Repeat">
          <Select value={rule} disabled={dropIn && published} onChange={(e) => setRule(e.target.value)}>
            <option value="none">Doesn&apos;t repeat</option>
            <option value="daily">Every day</option>
            <option value="weekly">Every week (same day and time)</option>
            <option value="dates">On dates I choose</option>
          </Select>
        </Field>
        {rule !== "none" && (
          <Field label="Last date (leave empty for no end)">
            <Input type="date" disabled={dropIn && published} value={until} onChange={(e) => setUntil(e.target.value)} />
          </Field>
        )}
      </div>
      {rule === "dates" && (
        <Field label="Dates (YYYY-MM-DD, separated by commas). Same start time as the first session.">
          <Input value={dates} disabled={dropIn && published} onChange={(e) => setDates(e.target.value)} placeholder="2026-11-05, 2026-11-19" />
        </Field>
      )}
      <div className="flex flex-wrap gap-2">
        {dropIn && published && <p className="text-sm text-muted">To change the pattern, cancel this series and create another. You can still change individual dates.</p>}
        <Button onClick={saveRule} disabled={busy || (dropIn && published)}>{busy ? "Saving…" : "Save repeat"}</Button>
        {data && data.repeatRule !== "none" && <Button variant="ghost" onClick={cancelSeries}>Cancel whole series</Button>}
      </div>
      {data && data.repeatRule !== "none" && (
        <div className="space-y-2">
          <p className="text-sm text-muted">Sessions are planned {data.windowWeeks} weeks ahead and topped up every night.</p>
          <ul className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)]">
            {upcoming.map((s) => (
              <li key={s.id} className="space-y-2 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={s.status === "cancelled" ? "text-muted line-through" : ""}>
                    {when(s.startsAt)}
                    {s.edited ? " · changed" : ""}
                    {s.note ? ` · ${s.note}` : ""}
                    {s.posterUrl ? " · own poster" : ""}
                  </span>
                  <span className="flex gap-2">
                    {s.status === "cancelled" ? (
                      <button className="text-gold underline" onClick={() => patch(s, { status: "scheduled" }, "Session restored")}>Restore</button>
                    ) : (
                      <>
                        <button className="text-gold underline" onClick={() => { setEditing(editing === s.id ? null : s.id); setMoveTo(toLocalInput(s.startsAt)); }}>Edit</button>
                        <button className="text-gold underline" onClick={() => patch(s, { status: "cancelled" }, "Session cancelled")}>Cancel</button>
                      </>
                    )}
                  </span>
                </div>
                {editing === s.id && (
                  <div className="space-y-3 rounded-xl bg-[var(--card)] p-3">
                    <Field label="New start (SAST)">
                      <Input type="datetime-local" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} />
                    </Field>
                    <Button onClick={() => patch(s, { startsAt: `${moveTo}:00+02:00` }, "Session moved")}>Move session</Button>
                    <BannerUpload value={s.posterUrl || ""} hideLink uploadPath={`/api/v1/organizer/events/${eventId}/sessions/${s.id}/banner`} onChange={(u) => sessionPoster(s, u)} />
                    <p className="text-xs text-muted">Optional: a poster just for this session. Remove it to use the series poster.</p>
                  </div>
                )}
              </li>
            ))}
            {upcoming.length === 0 && <li className="p-3 text-sm text-muted">No upcoming sessions.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

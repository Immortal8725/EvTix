// Recurring events: one place that decides whether an event repeats and how to label it.
// Pure (no "@/" imports) so node:test can load it.

export type RepeatFields = { repeatRule?: string | null; repeatUntil?: string | null; listingType?: string | null };

/** True for any event (ticketed, free, external, church service or drop-in activity) with a repeat rule other than "none". */
export function isRecurring(e: RepeatFields | null | undefined): boolean {
  const rule = (e?.repeatRule ?? "").trim().toLowerCase();
  return rule !== "" && rule !== "none";
}

/** Short badge text, e.g. "Repeats every week". Empty when the event happens once. */
export function repeatBadge(e: RepeatFields | null | undefined): string {
  if (!isRecurring(e)) return "";
  const rule = (e?.repeatRule ?? "").trim().toLowerCase();
  if (rule === "weekly") return "Repeats every week";
  if (rule === "daily") return "Repeats every day";
  if (rule === "dates") return "Repeats on selected dates";
  return "Repeats";
}

function dayLabel(iso: string): string {
  const d = new Date(iso.length === 10 ? iso + "T12:00:00+02:00" : iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-ZA", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Johannesburg" }).format(d);
}

/** "Until 28 Feb 2027" when the series has a last day, otherwise "No end date". */
export function repeatUntilLabel(e: RepeatFields | null | undefined): string {
  if (!isRecurring(e)) return "";
  const until = e?.repeatUntil ? dayLabel(e.repeatUntil) : "";
  return until ? "Until " + until : "No end date";
}

/** Upcoming session dates to show, soonest first, skipping cancelled ones. */
export function upcomingSessions<T extends { startsAt: string; status?: string }>(sessions: T[] | null | undefined, limit = 8): T[] {
  if (!sessions) return [];
  return sessions
    .filter((s) => s.status !== "cancelled")
    .slice()
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .slice(0, limit);
}

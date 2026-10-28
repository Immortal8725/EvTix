import { isListable, type SeoEvent } from "./seo";

/** Titles and venues that are clearly test entries, not real events. */
const JUNK = /^(test|testing|demo|asdf|qwerty|lorem|xxx+|aaa+|sample|dummy)\b/i;

/** True when an event looks like a test entry: very short title or venue, or a test word up front. */
export function isJunk(e: Pick<SeoEvent, "title" | "venueName">) {
  const title = (e.title || "").trim();
  const venue = (e.venueName || "").trim();
  return title.length < 3 || venue.length < 3 || JUNK.test(title) || JUNK.test(venue);
}

/** Public lists show only live, upcoming, South African, real-looking events. */
export function publicEvents<T extends SeoEvent>(events: T[], now = new Date()): T[] {
  return events.filter((e) => isListable(e, now) && !isJunk(e));
}

/** What the bottom ticket bar should say for an event. */
export type BarState = { label: string; cta: string; href: string; disabled?: boolean };
export function ticketBar(
  e: Pick<SeoEvent, "status"> & { soldOut?: boolean; startDateTime: string; endDateTime?: string },
  from: string | null,
  now = new Date(),
): BarState {
  const end = new Date(e.endDateTime || e.startDateTime).getTime();
  if (e.status === "cancelled") return { label: "This event was cancelled", cta: "Event cancelled", href: "#tickets", disabled: true };
  if (!Number.isNaN(end) && end < now.getTime()) return { label: "This event is over", cta: "Event ended", href: "#tickets", disabled: true };
  if (e.soldOut) return { label: "Sold out", cta: "Join waiting list", href: "#tickets" };
  return { label: from ? `From ${from}` : "Tickets", cta: "Get tickets", href: "#tickets" };
}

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

/** External listings: shown on Azantix, but the tickets are sold by the organiser on another site. */
export type ExternalFields = { listingType?: string | null; externalTicketUrl?: string | null; externalTicketLabel?: string | null };
export const NOT_SOLD_HERE = "Tickets are sold by the organiser, not on Azantix.";
export const DEFAULT_EXTERNAL_LABEL = "Tickets on the official site";

export function isExternal(e: ExternalFields | null | undefined) {
  return e?.listingType === "external";
}

export function isDropIn(e: ExternalFields | null | undefined) {
  return e?.listingType === "drop_in";
}

/** Only a plain https link is ever used as the seller button (the API checks this too). */
export function safeTicketUrl(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" && u.hostname.includes(".") && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}

export function externalLabel(e: ExternalFields) {
  return (e.externalTicketLabel || "").trim() || DEFAULT_EXTERNAL_LABEL;
}

/** Price line on cards. External listings never show an Azantix price or "Waitlist". */
export function cardPriceText(e: ExternalFields, from: number | null | undefined, fmt: (n: number) => string, free = "Free") {
  if (isDropIn(e)) return "No tickets needed";
  if (isExternal(e)) return "Tickets sold elsewhere";
  if (from == null) return "Waitlist";
  return from === 0 ? free : `From ${fmt(from)}`;
}

/** What the bottom ticket bar should say for an event. */
export type BarState = { label: string; cta: string; href: string; disabled?: boolean; external?: boolean };
export function ticketBar(
  e: Pick<SeoEvent, "status"> & { soldOut?: boolean; startDateTime: string; endDateTime?: string } & ExternalFields,
  from: string | null,
  now = new Date(),
): BarState {
  const end = new Date(e.endDateTime || e.startDateTime).getTime();
  if (e.status === "cancelled") return { label: "This event was cancelled", cta: "Event cancelled", href: "#tickets", disabled: true };
  if (!Number.isNaN(end) && end < now.getTime()) return { label: "This event is over", cta: "Event ended", href: "#tickets", disabled: true };
  if (isDropIn(e)) return { label: "No tickets needed", cta: "Activity dates", href: "#activity-dates" };
  if (isExternal(e)) {
    const href = safeTicketUrl(e.externalTicketUrl);
    if (!href) return { label: "Sold by the organiser", cta: "Ticket link unavailable", href: "#tickets", disabled: true };
    return { label: "Sold by the organiser", cta: externalLabel(e), href, external: true };
  }
  if (e.soldOut) return { label: "Sold out", cta: "Join waiting list", href: "#tickets" };
  return { label: from ? `From ${from}` : "Tickets", cta: "Get tickets", href: "#tickets" };
}

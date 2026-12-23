import { cardPriceText, externalLabel, isDropIn, isExternal, safeTicketUrl, type ExternalFields } from "./listing";

/** The slice of an event the home feed needs. Built on the server from the public event list. */
export type FeedEvent = ExternalFields & {
  id: string;
  slug: string;
  title: string;
  startDateTime: string;
  venueName: string;
  city: string;
  bannerImageUrl?: string;
  currency?: string;
  soldOut?: boolean;
  ticketTypes?: { id?: string; name?: string; price: number; soldOut?: boolean; quantityAvailable?: number }[];
  organizer?: { id?: string; businessName: string; slug?: string; followerCount?: number } | null;
};

export type FeedTicketAction = {
  href: string;
  label: string;
  /** True when the button leaves Azantix for the official seller. */
  external: boolean;
  /** Short line under the post saying where tickets are sold or the price. */
  note: string;
};

/**
 * Ticket button for a feed post. External listings always point at the official seller
 * (or the event page when that link is missing), never at Azantix checkout.
 */
export function feedTicketAction(e: FeedEvent, fmt: (n: number) => string): FeedTicketAction {
  const page = `/events/${encodeURIComponent(e.slug)}`;
  if (isExternal(e)) {
    const seller = safeTicketUrl(e.externalTicketUrl);
    return seller
      ? { href: seller, label: `${externalLabel(e)} ↗`, external: true, note: "Tickets sold elsewhere" }
      : { href: page, label: "View event", external: false, note: "Tickets sold elsewhere" };
  }
  if (isDropIn(e)) return { href: `${page}#activity-dates`, label: "Activity dates", external: false, note: "No tickets needed" };
  const prices = (e.ticketTypes || []).filter((t) => !t.soldOut).map((t) => Number(t.price));
  const from = prices.length ? Math.min(...prices) : null;
  const note = cardPriceText(e, from, fmt);
  if (e.soldOut) return { href: `${page}#tickets`, label: "Join waiting list", external: false, note };
  return { href: `${page}#tickets`, label: "Get tickets", external: false, note };
}

type Dated = { startDateTime: string };

function startsAt(e: Dated) {
  return new Date(e.startDateTime).getTime();
}

/**
 * Home order: events that have not started yet come first, soonest first. Events whose start date has
 * already passed follow, most recent first, even when a long end date keeps them listed (for example a
 * listing that started on 1 Dec but ends in February). When nothing is still ahead, the already-started
 * events are kept so the row is not left empty.
 */
export function upcomingFirst<T extends Dated>(events: T[], now: Date = new Date()): T[] {
  const t = now.getTime();
  const ahead: T[] = [];
  const started: T[] = [];
  for (const e of events) {
    const s = startsAt(e);
    if (!Number.isNaN(s) && s < t) started.push(e);
    else ahead.push(e);
  }
  ahead.sort((a, b) => a.startDateTime.localeCompare(b.startDateTime));
  started.sort((a, b) => b.startDateTime.localeCompare(a.startDateTime));
  return ahead.length ? [...ahead, ...started] : started;
}

/** Events for the stories row: upcoming events that have a real poster, not-yet-started first. */
export function storyEvents<T extends Dated & { bannerImageUrl?: string }>(events: T[], limit = 20, now: Date = new Date()): T[] {
  return upcomingFirst(
    events.filter((e) => !!e.bannerImageUrl),
    now,
  ).slice(0, limit);
}

/** Feed order: not-yet-started events first, soonest first. */
export function feedOrder<T extends Dated>(events: T[], now: Date = new Date()): T[] {
  return upcomingFirst(events, now);
}

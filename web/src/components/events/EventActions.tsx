"use client";

import { useState, useTransition } from "react";
import { likeEvent, saveEvent, setGoing, setInterested } from "@/app/actions/events";
import type { Event } from "@/types/event";
import { SendEventButton } from "@/components/social-phases-ui";

export function EventActions({ event }: { event: Event }) {
  const [liked, setLiked] = useState(event.isLiked);
  const [saved, setSaved] = useState(event.isSaved);
  const [interested, setInterestedOn] = useState(event.isInterested);
  const [going, setGoingOn] = useState(event.isGoing);
  const [likes, setLikes] = useState(event.likes);
  const [interestedCount, setInterestedCount] = useState(event.interested);
  const [goingCount, setGoingCount] = useState(event.going);
  const [, start] = useTransition();

  function toggleLike() {
    const next = !liked;
    setLiked(next);
    setLikes((n) => n + (next ? 1 : -1));
    start(async () => {
      await likeEvent(event.id);
    });
  }

  function toggleSave() {
    setSaved((on) => !on);
    start(async () => {
      await saveEvent(event.id);
    });
  }

  function toggleInterested() {
    const next = !interested;
    setInterestedOn(next);
    setInterestedCount((n) => n + (next ? 1 : -1));
    start(async () => {
      await setInterested(event.id);
    });
  }

  function toggleGoing() {
    const next = !going;
    setGoingOn(next);
    setGoingCount((n) => n + (next ? 1 : -1));
    start(async () => {
      await setGoing(event.id);
    });
  }

  async function share() {
    const url = new URL(event.ticketUrl, window.location.origin).toString();
    if (navigator.share) {
      await navigator.share({ title: event.title, url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(url).catch(() => undefined);
  }

  const available = event.tickets.filter((ticket) => !ticket.soldOut);
  const [ticketId, setTicketId] = useState(available[0]?.id || "");
  const chosen = available.find((ticket) => ticket.id === ticketId) || available[0];
  const price = event.priceFrom === 0 ? "Free entry" : event.priceFrom == null ? "Price on event page" : `Tickets from R${event.priceFrom}`;

  return (
    <div className="space-y-3 px-4 pb-4">
      <div className="flex items-center">
        <button type="button" aria-pressed={liked} aria-label={liked ? `Unlike ${event.title}` : `Like ${event.title}`} onClick={toggleLike} className="inline-flex size-11 items-center justify-center">
          <Heart filled={liked} />
        </button>
        <span className="text-sm text-muted">{likes}</span>
        <span className="ml-2 inline-flex size-11 items-center justify-center text-paper" aria-label={`${event.comments} comments`}>
          <CommentIcon />
        </span>
        <span className="text-sm text-muted">{event.comments}</span>
        <button type="button" aria-label={`Share ${event.title}`} onClick={share} className="inline-flex size-11 items-center justify-center text-paper">
          <ShareIcon />
        </button>
        <SendEventButton eventId={event.id} eventTitle={event.title} returnPath="/" compact />
        <button type="button" aria-pressed={saved} aria-label={saved ? `Remove ${event.title} from saved` : `Save ${event.title}`} onClick={toggleSave} className="ml-auto inline-flex size-11 items-center justify-center">
          <Bookmark filled={saved} />
        </button>
      </div>
      <ul className="space-y-1.5 text-sm text-paper">
        <li className="flex items-center gap-2">
          <CalendarIcon />
          <time dateTime={event.startsAt}>{when(event.startsAt)}</time>
        </li>
        <li className="flex items-center gap-2">
          <PinIcon />
          <span>{event.venueName} · {event.city}</span>
        </li>
        <li className="flex items-center gap-2">
          <TicketIcon />
          <span>{chosen ? money(chosen.price) : price}</span>
        </li>
      </ul>
      {available.length > 0 ? (
        <label className="block text-sm">
          <span className="mb-1 block text-muted">Available tickets</span>
          <select
            value={ticketId}
            onChange={(e) => setTicketId(e.target.value)}
            aria-label={`Available tickets for ${event.title}`}
            className="min-h-11 w-full rounded-[16px] border border-line bg-input px-3 text-paper"
          >
            {available.map((ticket) => (
              <option key={ticket.id} value={ticket.id}>
                {ticket.name} · {money(ticket.price)}
                {ticket.available != null ? ` · ${ticket.available} left` : ""}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="text-sm text-muted">{price}</p>
      )}
      <a href={event.ticketUrl} target="_blank" rel="noopener noreferrer" className="flex h-14 items-center justify-center rounded-[16px] bg-action text-base font-semibold text-action-fg">
        Get tickets
      </a>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" aria-pressed={interested} onClick={toggleInterested} className={`min-h-11 rounded-[16px] border text-sm font-semibold ${interested ? "border-gold bg-gold/15 text-gold" : "border-line text-paper"}`}>
          Interested · {interestedCount}
        </button>
        <button type="button" aria-pressed={going} onClick={toggleGoing} className={`min-h-11 rounded-[16px] border text-sm font-semibold ${going ? "border-action bg-action/15 text-action-text" : "border-line text-paper"}`}>
          Going · {goingCount}
        </button>
      </div>
    </div>
  );
}

function money(amount: number) {
  return amount === 0 ? "Free" : `R${amount}`;
}

function when(iso: string) {
  return new Intl.DateTimeFormat("en-ZA", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Johannesburg",
  }).format(new Date(iso));
}

function Heart({ filled }: { filled: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" className={filled ? "fill-gold text-gold" : "text-paper"}>
      <path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.6-7 9-7 9Z" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function Bookmark({ filled }: { filled: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" className={filled ? "fill-gold text-gold" : "text-paper"}>
      <path d="M7 4h10a1 1 0 0 1 1 1v15l-6-3-6 3V5a1 1 0 0 1 1-1Z" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function CommentIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 17.5 4 20V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6Z" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="6" cy="12" r="2" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="17" cy="7" r="2" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="17" cy="17" r="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="m8 11 7-3M8 13l7 3" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="text-gold">
      <rect x="4" y="5" width="16" height="15" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 3v4M16 3v4M4 10h16" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="text-gold">
      <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="11" r="2" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function TicketIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="text-gold">
      <path d="M4 8a2 2 0 0 0 2-2h12a2 2 0 0 0 2 2v2a2 2 0 0 1 0 4v2a2 2 0 0 0-2 2H6a2 2 0 0 0-2-2v-2a2 2 0 0 1 0-4V8Z" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { MessageCircle, Send, X, ChevronLeft, ChevronRight } from "lucide-react";
import { money, when } from "@/lib/api";
import { eventBlurb, nativeShare } from "@/lib/share";
import { isExternal } from "@/lib/listing";
import { feedOrder, feedTicketAction, storyEvents, type FeedEvent } from "@/lib/home-feed";
import { Banner } from "@/components/banner";
import { EventLikeButton } from "@/components/event-like-button";
import { FollowOrganiser } from "@/components/follow-organiser";

const PAGE = 8;
function eventPath(e: { slug: string }) {
  return `/events/${encodeURIComponent(e.slug)}`;
}

function ShareButton({ event }: { event: FeedEvent }) {
  return (
    <button
      type="button"
      aria-label={`Share ${event.title}`}
      title="Share"
      className="inline-flex size-11 items-center justify-center rounded-full hover:bg-input focus-visible:outline focus-visible:outline-2"
      onClick={() => {
        const url = `${window.location.origin}${eventPath(event)}`;
        nativeShare({ title: event.title, text: eventBlurb(event.title, when(event.startDateTime), url), url })
          .then((mode) => {
            if (mode === "copied") toast.success("Link copied");
          })
          .catch(() => {});
      }}
    >
      <Send className="size-6" aria-hidden="true" />
    </button>
  );
}

function TicketAction({ event, className = "" }: { event: FeedEvent; className?: string }) {
  const action = feedTicketAction(event, (n) => money(n, event.currency || "ZAR"));
  const cls = `inline-flex min-h-11 items-center justify-center rounded-full bg-gold px-4 text-sm font-semibold text-ink hover:bg-gold-hover ${className}`;
  if (action.external) {
    return (
      <a href={action.href} target="_blank" rel="noopener noreferrer nofollow" aria-label={`${action.label.replace(" ↗", "")} for ${event.title} (opens the official seller in a new tab)`} className={cls}>
        {action.label}
      </a>
    );
  }
  return (
    <Link href={action.href} className={cls}>
      {action.label}
    </Link>
  );
}

/** Full-screen story viewer for real event posters. */
function StoryViewer({ stories, index, onIndex, onClose }: { stories: FeedEvent[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const story = stories[index];
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onClose();
      if (ev.key === "ArrowRight" && index < stories.length - 1) onIndex(index + 1);
      if (ev.key === "ArrowLeft" && index > 0) onIndex(index - 1);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [index, stories.length, onClose, onIndex]);
  if (!story) return null;
  const place = [story.venueName, story.city].filter(Boolean).join(" · ");
  return (
    <div role="dialog" aria-modal="true" aria-label={`Story: ${story.title}`} className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3">
      <div className="relative flex h-full max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-card">
        <div className="flex gap-1 px-3 pt-3" aria-hidden="true">
          {stories.map((s, i) => (
            <span key={s.id} className={`h-0.5 flex-1 rounded-full ${i <= index ? "bg-gold" : "bg-line"}`} />
          ))}
        </div>
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <p className="min-w-0 truncate text-sm font-semibold text-paper">{story.title}</p>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close story" className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-input">
            <X className="size-6" aria-hidden="true" />
          </button>
        </div>
        <Link href={eventPath(story)} className="relative block min-h-0 flex-1 bg-input" onClick={onClose}>
          <Banner src={story.bannerImageUrl} title={story.title} className="h-full" size="hero" fit="contain" />
        </Link>
        <div className="space-y-2 p-3">
          <p className="text-sm text-muted">
            <time dateTime={story.startDateTime}>{when(story.startDateTime)}</time>
            {place && <> · {place}</>}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <TicketAction event={story} />
            <Link href={eventPath(story)} className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm font-semibold text-paper">
              View event
            </Link>
          </div>
        </div>
        {index > 0 && (
          <button type="button" onClick={() => onIndex(index - 1)} aria-label="Previous story" className="absolute left-2 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white">
            <ChevronLeft className="size-6" aria-hidden="true" />
          </button>
        )}
        {index < stories.length - 1 && (
          <button type="button" onClick={() => onIndex(index + 1)} aria-label="Next story" className="absolute right-2 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white">
            <ChevronRight className="size-6" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

function FeedPost({ event }: { event: FeedEvent }) {
  const page = eventPath(event);
  const external = isExternal(event);
  const action = feedTicketAction(event, (n) => money(n, event.currency || "ZAR"));
  const place = [event.venueName, event.city].filter(Boolean).join(" · ");
  const organiser = !external && event.organizer?.businessName ? event.organizer : null;
  return (
    <article className="overflow-hidden border-y border-line bg-card sm:rounded-2xl sm:border" aria-label={event.title}>
      <header className="flex items-center gap-3 px-4 py-3">
        <Link href={page} className="size-11 shrink-0 overflow-hidden rounded-full border-2 border-gold bg-input" aria-hidden="true" tabIndex={-1}>
          <Banner src={event.bannerImageUrl} title={event.title} className="h-full" size="thumb" />
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={page} className="block truncate font-semibold text-paper hover:underline">
            {event.title}
          </Link>
          <p className="truncate text-sm text-muted">{place}</p>
        </div>
        {external && <span className="shrink-0 rounded-full border border-line px-2.5 py-1 text-xs text-muted">Listed only</span>}
      </header>
      <Link href={page} className="block bg-input" aria-label={`Open ${event.title}`}>
        <Banner src={event.bannerImageUrl} title={event.title} className="aspect-[4/5] h-auto" size="hero" fit="contain" />
      </Link>
      <div className="flex items-center gap-1 px-2 pt-1">
        <Link href={`${page}#reviews-title`} aria-label={`Reviews for ${event.title}`} title="Reviews" className="inline-flex size-11 items-center justify-center rounded-full text-paper hover:bg-input">
          <MessageCircle className="size-6" aria-hidden="true" />
        </Link>
        <ShareButton event={event} />
        <div className="ml-auto">
          <TicketAction event={event} />
        </div>
      </div>
      <div className="space-y-2 px-4 pb-4 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <EventLikeButton eventId={event.id} />
          <span className="text-sm text-muted">{action.note}</span>
        </div>
        <p className="text-sm">
          <Link href={page} className="font-semibold text-paper hover:underline">
            {event.title}
          </Link>{" "}
          <span className="text-muted">
            <time dateTime={event.startDateTime}>{when(event.startDateTime)}</time>
            {place && <> · {place}</>}
          </span>
        </p>
        {/* External listings are posted by Azantix, not the event's organiser, so there is nobody here to follow. */}
        {organiser && (
          <FollowOrganiser
            organizerId={organiser.id}
            slug={organiser.slug}
            name={organiser.businessName}
            count={organiser.followerCount}
            returnPath={page}
          />
        )}
      </div>
    </article>
  );
}

/**
 * Instagram-style home feed built from real upcoming events: a stories row of real posters,
 * then photo-first posts with like, reviews, share and ticket actions.
 */
export function HomeEventFeed({ events }: { events: FeedEvent[] }) {
  const posts = feedOrder(events);
  const stories = storyEvents(events);
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<number | null>(null);

  if (posts.length === 0) return null;

  return (
    <section id="event-feed" aria-labelledby="event-feed-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="event-feed-title" className="font-display text-3xl">What&apos;s on</h2>
          <p className="text-sm text-muted">Upcoming events, soonest first. Tap a story or photo to open the event.</p>
        </div>
        <a className="text-sm font-semibold text-gold underline" href="#event-search">Search and filter</a>
      </div>

      {stories.length > 0 && (
        <nav aria-label="Event stories" className="-mx-4 border-y border-line sm:mx-0 sm:rounded-2xl sm:border">
          <ul className="flex gap-3 overflow-x-auto px-4 py-3">
            {stories.map((s, i) => (
              <li key={s.id} className="w-16 shrink-0 sm:w-20">
                <button type="button" onClick={() => setOpen(i)} aria-label={`View story, ${s.title}`} className="flex w-full flex-col items-center gap-1">
                  <span className="block rounded-full bg-gold p-0.5">
                    <span className="block size-14 overflow-hidden rounded-full border-2 border-card bg-input sm:size-16">
                      <Banner src={s.bannerImageUrl} title={s.title} className="h-full" size="thumb" />
                    </span>
                  </span>
                  <span className="w-full truncate text-center text-xs text-paper">{s.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <div className="mx-auto flex w-full max-w-xl flex-col gap-4 sm:gap-6">
        {posts.slice(0, shown).map((e) => (
          <FeedPost key={e.id} event={e} />
        ))}
        {shown < posts.length && (
          <button
            type="button"
            onClick={() => setShown((n) => n + PAGE)}
            className="mx-auto inline-flex min-h-11 items-center rounded-full border border-line px-5 text-sm font-semibold text-paper hover:border-gold"
          >
            Show more events
          </button>
        )}
      </div>

      {open !== null && <StoryViewer stories={stories} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </section>
  );
}

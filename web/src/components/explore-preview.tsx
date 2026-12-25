"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Heart, Send, Ticket, X } from "lucide-react";
import { toast } from "sonner";
import { Banner } from "@/components/banner";
import { SendToModal } from "@/components/social-phases-ui";
import { api, getToken, rememberInterest, safeNext } from "@/lib/api";
import type { DiscoveryEvent } from "@/lib/public-discovery";
import type { SignalKind } from "@/lib/explore-interest";

const LIKE_PREFIX = "azantix.event-like.local.v1:";
const GOING_PREFIX = "azantix.event-going.local.v1:device:";
const DOUBLE_MS = 320;

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeFlag(key: string, on: boolean): boolean {
  try {
    if (on) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/** Likes are private and kept on this device: per account when signed in, for the visitor when signed out. */
export function likeKey(userId: string | null | undefined, eventId: string) {
  return LIKE_PREFIX + (userId || "guest") + ":" + eventId;
}

export function goingKey(eventId: string) {
  return GOING_PREFIX + eventId;
}

export function readLikedIds(userId: string | null | undefined, ids: string[]) {
  return ids.filter((id) => readFlag(likeKey(userId, id)));
}

export function readGoingIds(ids: string[]) {
  return ids.filter((id) => readFlag(goingKey(id)));
}

type Burst = { id: number; x: number; y: number };

function whenLabel(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-ZA", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Johannesburg",
  }).format(d);
}

/**
 * Enlarged floating Explore preview. Double-click (desktop) or double-tap (phone) the poster to like it
 * with an Azantix gold heart burst. Quick actions: Like, Interested, Going, Send, View event / Tickets,
 * plus Previous / Next (buttons, arrow keys and swipe).
 */
export function ExplorePreview({
  items,
  index,
  userId,
  pillFor,
  onIndex,
  onClose,
  onSignal,
}: {
  items: DiscoveryEvent[];
  index: number;
  userId: string | null | undefined;
  pillFor: (id: string) => string | null;
  onIndex: (next: number) => void;
  onClose: () => void;
  onSignal: (event: DiscoveryEvent, kind: SignalKind) => void;
}) {
  const router = useRouter();
  const event = items[index];
  const [liked, setLiked] = useState(false);
  const [going, setGoing] = useState(false);
  const [interested, setInterested] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const [sendOpen, setSendOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const lastTap = useRef(0);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const burstId = useRef(0);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!event) return;
    setLiked(readFlag(likeKey(userId, event.id)));
    setGoing(readFlag(goingKey(event.id)));
  }, [event, userId]);

  const go = useCallback(
    (delta: number) => {
      if (items.length < 2) return;
      onIndex((index + delta + items.length) % items.length);
    },
    [index, items.length, onIndex],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sendOpen) return;
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [go, onClose, sendOpen]);

  if (!event || !mounted) return null;

  const path = "/events/" + encodeURIComponent(event.slug);
  const pill = pillFor(event.id);

  function burstAt(x: number, y: number) {
    const id = ++burstId.current;
    setBursts((b) => [...b, { id, x, y }]);
    window.setTimeout(() => setBursts((b) => b.filter((v) => v.id !== id)), 950);
  }

  function likeFromPoster(clientX: number, clientY: number, target: HTMLElement) {
    const rect = target.getBoundingClientRect();
    burstAt(clientX - rect.left, clientY - rect.top);
    if (!liked) {
      if (writeFlag(likeKey(userId, event.id), true)) {
        setLiked(true);
        onSignal(event, "like");
      }
    }
  }

  function onPosterPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse") return; // mouse uses double-click
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_MS) {
      lastTap.current = 0;
      likeFromPoster(e.clientX, e.clientY, e.currentTarget);
    } else {
      lastTap.current = now;
    }
  }

  function toggleLike() {
    const next = !liked;
    if (!writeFlag(likeKey(userId, event.id), next)) return;
    setLiked(next);
    onSignal(event, next ? "like" : "unlike");
  }

  function toggleGoing() {
    const next = !going;
    if (!writeFlag(goingKey(event.id), next)) return;
    setGoing(next);
    if (next) onSignal(event, "going");
  }

  async function toggleInterested() {
    if (!getToken()) {
      rememberInterest(event.id);
      router.push("/login?next=" + encodeURIComponent(safeNext(path)) + "&reason=interest");
      return;
    }
    const on = !!interested[event.id];
    setBusy(true);
    try {
      const res = await api<{ interested: boolean }>("/api/v1/events/" + event.id + "/interest", {
        method: "POST",
        body: JSON.stringify({ interested: !on }),
      });
      setInterested((m) => ({ ...m, [event.id]: !!res.interested }));
      if (res.interested) onSignal(event, "interested");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function openSend() {
    if (!getToken()) {
      router.push("/login?next=" + encodeURIComponent(safeNext("/explore")));
      return;
    }
    onSignal(event, "send");
    setSendOpen(true);
  }

  const actionBtn =
    "inline-flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold text-paper hover:bg-[var(--surface)] focus-visible:outline focus-visible:outline-2";

  return createPortal(
    <div
      className="explore-lightbox fixed inset-0 z-[45] flex items-center justify-center p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-label={event.title + " preview"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="explore-lightbox-card relative flex max-h-full w-full max-w-sm flex-col overflow-hidden rounded-3xl border border-line bg-[var(--card-bg)] shadow-2xl">
        <div className="flex items-center gap-2 px-3 py-2">
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-muted">
            {index + 1} of {items.length} · Explore picks
          </span>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="inline-flex size-10 items-center justify-center rounded-full text-paper hover:bg-[var(--surface)]"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <div
          className="relative mx-3 aspect-square touch-manipulation select-none overflow-hidden rounded-2xl bg-input"
          onDoubleClick={(e) => likeFromPoster(e.clientX, e.clientY, e.currentTarget)}
          onPointerUp={onPosterPointerUp}
          onTouchStart={(e) => {
            const t = e.touches[0];
            touchStart.current = { x: t.clientX, y: t.clientY };
          }}
          onTouchEnd={(e) => {
            const s = touchStart.current;
            touchStart.current = null;
            const t = e.changedTouches[0];
            if (!s || !t) return;
            const dx = t.clientX - s.x;
            const dy = t.clientY - s.y;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
          }}
          data-testid="explore-preview-poster"
        >
          <Banner src={event.bannerImageUrl} title={event.title} className="h-full w-full" size="hero" fit="cover" />
          {pill && (
            <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-[var(--gold-2)] backdrop-blur">
              {pill}
            </span>
          )}
          {bursts.map((b) => (
            <span key={b.id} className="explore-heart-burst pointer-events-none absolute" style={{ left: b.x, top: b.y }} aria-hidden="true">
              <Heart className="size-24 fill-[var(--gold-2)] text-[var(--gold-2)] drop-shadow-[0_0_18px_rgba(232,195,106,0.75)]" />
            </span>
          ))}
          <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pb-2 pt-8 text-[11px] font-semibold text-white/90">
            Double-tap to like
          </span>
        </div>
        <div className="px-4 pt-3">
          <h2 className="font-display text-xl leading-tight text-paper">{event.title}</h2>
          <p className="mt-1 text-xs text-muted">
            {[whenLabel(event.startDateTime), event.venueName, event.city].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex items-stretch gap-1 px-2 pt-2" role="group" aria-label="Quick actions">
          <button type="button" aria-pressed={liked} onClick={toggleLike} className={actionBtn + (liked ? " !text-gold" : "")} aria-label={(liked ? "Unlike " : "Like ") + event.title}>
            <Heart className={"size-6 " + (liked ? "fill-gold text-gold" : "")} aria-hidden="true" />
            <span>{liked ? "Liked" : "Like"}</span>
          </button>
          <button
            type="button"
            aria-pressed={!!interested[event.id]}
            disabled={busy}
            onClick={toggleInterested}
            className={actionBtn + (interested[event.id] ? " !text-gold" : "")}
          >
            <span aria-hidden="true" className="text-lg leading-6">★</span>
            <span>{interested[event.id] ? "Interested ✓" : "Interested"}</span>
          </button>
          <button type="button" aria-pressed={going} onClick={toggleGoing} className={actionBtn + (going ? " !text-gold" : "")}>
            <span aria-hidden="true" className="text-lg leading-6">{going ? "✓" : "◎"}</span>
            <span>{going ? "Going ✓" : "Going"}</span>
          </button>
          <button type="button" onClick={openSend} className={actionBtn} aria-label={"Send " + event.title + " to a friend or squad"}>
            <Send className="size-6" aria-hidden="true" />
            <span>Send</span>
          </button>
        </div>
        <div className="flex items-center gap-2 px-3 pb-3 pt-2">
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Previous event"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-line text-paper hover:border-gold"
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          <Link
            href={path}
            onClick={() => onSignal(event, "open")}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-action px-4 text-sm font-semibold text-action-fg"
          >
            <Ticket className="size-4" aria-hidden="true" />
            View event / Tickets
          </Link>
          <button
            type="button"
            onClick={() => go(1)}
            aria-label="Next event"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-line text-paper hover:border-gold"
          >
            <ChevronRight className="size-5" aria-hidden="true" />
          </button>
        </div>
        <p className="sr-only" role="status">{liked ? "Liked " + event.title : ""}</p>
      </div>
      <SendToModal open={sendOpen} onClose={() => setSendOpen(false)} eventId={event.id} eventTitle={event.title} kind="event" />
    </div>,
    document.body,
  );
}

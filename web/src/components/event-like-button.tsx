"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getToken, getUser, SESSION_EVENT } from "@/lib/api";

const CHANGED = "azantix:prototype-event-like";
const events = [SESSION_EVENT, CHANGED, "storage"];

function storageKey(eventId: string) {
  const userId = getToken() && getUser()?.id;
  return userId ? `azantix.event-like.local.v1:${userId}:${eventId}` : null;
}

export function EventLikeButton({ eventId }: { eventId: string }) {
  const [state, setState] = useState<{ key: string | null; liked: boolean }>();
  const [error, setError] = useState(false);

  useEffect(() => {
    function refresh() {
      try {
        const key = storageKey(eventId);
        setState({ key, liked: key !== null && localStorage.getItem(key) === "1" });
        setError(false);
      } catch { setError(true); }
    }
    refresh();
    events.forEach((name) => window.addEventListener(name, refresh));
    return () => events.forEach((name) => window.removeEventListener(name, refresh));
  }, [eventId]);

  function toggle() {
    try {
      const key = storageKey(eventId);
      if (!key || key !== state?.key || error) return;
      if (localStorage.getItem(key) === "1") localStorage.removeItem(key);
      else localStorage.setItem(key, "1");
      window.dispatchEvent(new Event(CHANGED));
    } catch { setError(true); }
  }

  if (error) return <span role="status" className="text-xs text-muted">Likes are unavailable in this browser.</span>;
  if (!state) return null;
  const base = "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-line px-3 text-sm font-semibold hover:bg-input focus-visible:outline focus-visible:outline-2";
  if (!state.key) return <Link className={base} href="/login">Sign in to like</Link>;
  return (
    <button type="button" aria-label="Like event" aria-pressed={state.liked} title="Private like on this browser"
      onClick={toggle} className={`${base} ${state.liked ? "border-gold text-gold" : ""}`}>
      <span aria-hidden="true">{state.liked ? "♥" : "♡"}</span>
      {state.liked ? "Liked" : "Like"}
    </button>
  );
}

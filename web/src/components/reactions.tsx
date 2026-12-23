"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getToken, getUser, SESSION_EVENT } from "@/lib/api";
import {
  addReply,
  nextReaction,
  parseReplies,
  reactionLabel,
  reactionStorageKey,
  REACTIONS,
  storyLikeStorageKey,
  storyReplyStorageKey,
  postReplyStorageKey,
  type ReactionEmoji,
  type ReactionTarget,
  type StoryReply,
} from "@/lib/reactions";

/** The signed-in account id on this browser, or null when signed out. Undefined until the browser is read. */
export function useSignedInId(): string | null | undefined {
  const [id, setId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const refresh = () => {
      try {
        setId((getToken() && getUser()?.id) || null);
      } catch {
        setId(null);
      }
    };
    refresh();
    window.addEventListener(SESSION_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(SESSION_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return id;
}

function readKey(key: string | null): string | null {
  if (!key) return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeKey(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** One reaction per person per story or comment, kept on this device only (like feed likes). */
export function useLocalReaction(target: ReactionTarget, id: string) {
  const userId = useSignedInId();
  const key = userId ? reactionStorageKey(target, userId, id) : null;
  const [value, setValue] = useState("");
  useEffect(() => {
    setValue(readKey(key) ?? "");
  }, [key]);
  const pick = (emoji: ReactionEmoji): string => {
    if (!key) return value;
    const next = nextReaction(value, emoji);
    if (!writeKey(key, next || null)) return value;
    setValue(next);
    return next;
  };
  return { ready: userId !== undefined, available: !!key, value, pick };
}

/** The story heart, kept on this device only. */
export function useStoryLike(eventId: string) {
  const userId = useSignedInId();
  const key = userId ? storyLikeStorageKey(userId, eventId) : null;
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(readKey(key) === "1");
  }, [key]);
  const toggle = () => {
    if (!key) return false;
    const next = !on;
    if (!writeKey(key, next ? "1" : null)) return on;
    setOn(next);
    return next;
  };
  return { on, toggle };
}

/** Replies to a story, kept on this device only. Organisers do not receive them yet. */
export function useStoryReplies(eventId: string) {
  return useDeviceReplies(storyReplyStorageKey, eventId);
}

/** Comments on a feed post, kept on this device only. */
export function usePostReplies(eventId: string) {
  return useDeviceReplies(postReplyStorageKey, eventId);
}

function useDeviceReplies(keyFor: (userId: string, eventId: string) => string, eventId: string) {
  const userId = useSignedInId();
  const key = userId ? keyFor(userId, eventId) : null;
  const [replies, setReplies] = useState<StoryReply[]>([]);
  useEffect(() => {
    setReplies(parseReplies(readKey(key)));
  }, [key]);
  const add = (text: string) => {
    if (!key) return false;
    const next = addReply(replies, text, new Date().toISOString());
    if (next === replies || !writeKey(key, JSON.stringify(next))) return false;
    setReplies(next);
    return true;
  };
  return { replies, add, signedIn: userId !== null && userId !== undefined, ready: userId !== undefined };
}

/**
 * Small Instagram-style reaction row for a comment (an event review). Toggleable, one reaction per
 * person, private to this device. Signed-out visitors get a sign-in link, the same rule as feed likes.
 */
export function CommentReactions({ id, about, returnPath }: { id: string; about: string; returnPath: string }) {
  const r = useLocalReaction("review", id);
  if (!r.ready) return <div className="mt-2 min-h-11" aria-hidden="true" />;
  if (!r.available) {
    return (
      <Link
        href={"/login?next=" + encodeURIComponent(returnPath)}
        className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-gold hover:underline"
        aria-label={"Sign in to react to " + about}
      >
        <span aria-hidden="true">❤️</span> Sign in to react
      </Link>
    );
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1" role="group" aria-label={"React to " + about}>
      {REACTIONS.map((item) => {
        const on = r.value === item.emoji;
        return (
          <button
            key={item.label}
            type="button"
            aria-pressed={on}
            aria-label={(on ? "Remove " + item.label + " reaction from " : "React " + item.label + " to ") + about}
            title={on ? "Remove reaction" : item.label}
            onClick={() => r.pick(item.emoji)}
            className={
              "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border px-2 text-lg transition-colors " +
              (on ? "border-gold bg-gold text-ink" : "border-line bg-transparent hover:border-gold")
            }
          >
            <span aria-hidden="true">{item.emoji}</span>
          </button>
        );
      })}
      <span className="ml-1 text-xs text-paper/70" aria-live="polite">
        {r.value ? "You reacted " + reactionLabel(r.value) : ""}
      </span>
    </div>
  );
}

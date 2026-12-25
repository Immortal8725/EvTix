"use client";

import Link from "next/link";
import { Users } from "lucide-react";

/** Friendly prompt when the Following feed has nothing to show. */
export function FollowingEmptyState({
  signedIn,
  followingCount,
  onShowForYou,
}: {
  signedIn: boolean;
  followingCount: number;
  onShowForYou: () => void;
}) {
  const title = !signedIn
    ? "Sign in to see posts from accounts you follow"
    : followingCount === 0
      ? "You're not following anyone yet"
      : "No new posts from accounts you follow";
  const body = !signedIn
    ? "Following shows the newest posts from people, shops and organisers you follow, in time order."
    : followingCount === 0
      ? "Follow people, shops and organisers and their newest posts will appear here."
      : "When the people you follow post something new, it will show up here.";
  return (
    <div className="rounded-2xl border border-line bg-[var(--card-bg)] p-6 text-center">
      <Users className="mx-auto size-7 text-[var(--gold-text)]" aria-hidden="true" />
      <h3 className="mt-2 text-sm font-semibold text-paper">{title}</h3>
      <p className="mx-auto mt-1 max-w-sm text-xs text-muted">{body}</p>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        {!signedIn ? (
          <Link
            href="/login?next=/posts"
            className="inline-flex min-h-9 items-center rounded-full bg-action px-4 text-xs font-semibold text-action-fg hover:bg-action-hover"
          >
            Sign in
          </Link>
        ) : (
          <Link
            href="/explore"
            className="inline-flex min-h-9 items-center rounded-full bg-action px-4 text-xs font-semibold text-action-fg hover:bg-action-hover"
          >
            Discover people
          </Link>
        )}
        <button
          type="button"
          onClick={onShowForYou}
          className="inline-flex min-h-9 items-center rounded-full border border-line px-4 text-xs font-semibold text-paper hover:border-gold"
        >
          See For You
        </button>
      </div>
    </div>
  );
}

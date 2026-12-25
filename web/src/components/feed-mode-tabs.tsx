"use client";

import { FEED_MODES, type FeedMode } from "@/lib/feed-algorithm";

/** For You (gold active pill) / Following switcher used on Home and /posts. */
export function FeedModeTabs({
  mode,
  onChange,
  size = "md",
}: {
  mode: FeedMode;
  onChange: (mode: FeedMode) => void;
  size?: "sm" | "md";
}) {
  return (
    <div
      role="tablist"
      aria-label="Feed"
      className="inline-flex items-center gap-1 rounded-full border border-line bg-[var(--surface)] p-1"
    >
      {FEED_MODES.map((m) => {
        const active = mode === m.value;
        return (
          <button
            key={m.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(m.value)}
            className={
              "inline-flex items-center rounded-full font-semibold transition-colors " +
              (size === "sm" ? "min-h-7 px-3 text-[11px] " : "min-h-8 px-4 text-xs ") +
              (active ? "bg-gold text-ink shadow-sm" : "text-muted hover:text-paper")
            }
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
}

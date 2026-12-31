"use client";

import { useEffect, useRef } from "react";
import { LoaderCircle } from "lucide-react";

const fullRow = { gridColumn: "1 / -1", flexShrink: 0 } as const;
import { useInfiniteScroll, type InfiniteScrollOptions } from "@/lib/use-infinite-scroll";
import { CHEAP_REMAINING_ITEMS, registerBottomList, setFeedPaused, useFeedPaused } from "@/lib/scroll-arrows";

type Props = InfiniteScrollOptions & {
  itemCount: number;
  fallbackLabel?: string;
  fallbackClassName?: string;
  as?: "div" | "li";
  hideEnd?: boolean;
  looping?: boolean;
  /** Remaining items already in memory, for a finite list that can reveal them all. */
  remaining?: number;
  onLoadAll?: () => void;
};

const defaultButton =
  "inline-flex min-h-11 items-center rounded-full border border-line px-5 text-sm font-semibold text-paper hover:border-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

export function InfiniteSentinel({
  itemCount,
  fallbackLabel = "Show more",
  fallbackClassName = defaultButton,
  as: Tag = "div",
  hideEnd = false,
  looping = false,
  remaining = 0,
  onLoadAll,
  ...options
}: Props) {
  const { ref, node, supported, failed, loading, loadMore } = useInfiniteScroll(options);
  const paused = useFeedPaused();
  const control = useRef({ node, looping, remaining, onLoadAll });
  useEffect(() => {
    control.current = { node, looping, remaining, onLoadAll };
  });
  useEffect(() => {
    if (!node) return;
    return registerBottomList(() => {
      const c = control.current;
      return {
        element: () => c.node,
        looping: c.looping,
        loadAll: !c.looping && c.onLoadAll && c.remaining > 0 && c.remaining <= CHEAP_REMAINING_ITEMS ? c.onLoadAll : undefined,
      };
    });
  }, [node]);

  if (!options.hasMore) {
    return itemCount > 0 && !hideEnd ? (
      <Tag data-testid="infinite-end" style={fullRow} className="list-none px-4 py-5 text-center text-sm text-muted">
        You&apos;re all caught up
      </Tag>
    ) : null;
  }

  return (
    <Tag ref={ref} data-testid="infinite-sentinel" data-infinite-failed={failed ? "true" : undefined} data-infinite-paused={paused ? "true" : undefined} style={fullRow} className="min-h-11 w-full list-none px-4 py-5 text-center" aria-busy={loading}>
      {paused ? (
        looping ? null : (
          <div className="flex flex-col items-center gap-2 text-sm text-muted">
            <span data-testid="infinite-current-end">You&apos;re at the end of the loaded items</span>
            <button
              type="button"
              className="min-h-11 px-3 text-sm font-semibold text-[var(--gold-text)] underline"
              onClick={() => {
                setFeedPaused(false);
                void loadMore();
              }}
            >
              {failed ? "Try again" : "Show more"}
            </button>
          </div>
        )
      ) : loading ? (
        <div role="status" data-testid="infinite-loading" className="flex flex-col items-center gap-3 text-sm text-muted">
          <div className="grid w-full grid-cols-3 gap-1" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-16 rounded-md border border-line bg-card motion-safe:animate-pulse" />
            ))}
          </div>
          <span className="inline-flex items-center gap-2">
            <LoaderCircle className="size-4 animate-spin text-gold motion-reduce:animate-none" aria-hidden="true" />
            Loading more…
          </span>
        </div>
      ) : failed ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button type="button" onClick={() => void loadMore()} className={defaultButton}>
            Try again
          </button>
          <button type="button" onClick={() => void loadMore()} className={fallbackClassName}>
            {fallbackLabel}
          </button>
        </div>
      ) : !supported ? (
        <button type="button" onClick={() => void loadMore()} className={fallbackClassName}>
          {fallbackLabel}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void loadMore()}
          className={"sr-only focus:not-sr-only " + defaultButton}
        >
          {fallbackLabel}
        </button>
      )}
    </Tag>
  );
}

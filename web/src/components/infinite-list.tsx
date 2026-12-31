"use client";

import { Children, cloneElement, Fragment, useState, type ReactElement, type ReactNode } from "react";
import { InfiniteSentinel } from "@/components/infinite-sentinel";
import { canLoop, hasInfiniteMore, infiniteItems, nextInfiniteCount } from "@/lib/infinite-items";

type Props = {
  children: ReactNode;
  loop?: boolean;
  pageSize?: number;
  resetKey?: string;
  as?: "div" | "li";
};

/** Progressively reveals a list. Set loop only for discovery feeds. */
export function InfiniteList({ children, loop = false, pageSize = 12, resetKey = "", as = "div" }: Props) {
  const items = Children.toArray(children);
  const identity = resetKey + "|" + String(loop);
  const [state, setState] = useState({ identity, count: pageSize });
  let count = state.count;
  if (state.identity !== identity) {
    count = pageSize;
    setState({ identity, count: pageSize });
  }

  const entries = infiniteItems(items, count, loop, (item, index) => {
    const key = (item as ReactElement | null)?.key;
    return key ?? index;
  });
  const looping = canLoop(items.length, loop);

  return (
    <>
      {entries.map(({ item, key }, i) => {
        let content = item;
        if (looping && i === items.length && item && typeof item === "object") {
          const el = item as ReactElement<Record<string, unknown>>;
          if (typeof el.type === "string") content = cloneElement(el, { "data-infinite-loop-start": "" });
        }
        return <Fragment key={key}>{content}</Fragment>;
      })}
      <InfiniteSentinel
        as={as}
        hasMore={hasInfiniteMore(count, items.length, loop)}
        batch={identity + "|" + count}
        itemCount={items.length}
        hideEnd={items.length <= pageSize}
        looping={looping}
        remaining={Math.max(0, items.length - count)}
        onLoadAll={() => setState({ identity, count: items.length })}
        onLoadMore={() => setState({ identity, count: nextInfiniteCount(count, items.length, pageSize, loop) })}
        fallbackLabel={count < items.length ? "Show more (" + (items.length - count) + " left)" : "Show more"}
      />
    </>
  );
}

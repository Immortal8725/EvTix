"use client";

import { Fragment, useRef, useState } from "react";
import { BlogCard } from "@/components/blog-card";
import { AdSlot } from "@/components/ad-slot";
import { InfiniteSentinel } from "@/components/infinite-sentinel";
import { listAdPositions } from "@/lib/adsense";
import type { BlogPage } from "@/lib/blog";

export function BlogInfiniteList({ initial, tag }: { initial: BlogPage; tag?: string }) {
  const [data, setData] = useState(initial);
  const [page, setPage] = useState(initial.page || 0);
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);

  async function loadMore() {
    if (busy.current || !data.hasMore) return;
    busy.current = true;
    setLoading(true);
    try {
      const next = page + 1;
      const q = new URLSearchParams({ ...(tag ? { tag } : {}), page: String(next) });
      const res = await fetch("/api/v1/blog?" + q.toString());
      if (!res.ok) throw new Error("Could not load stories");
      const body = (await res.json()) as BlogPage;
      if (!Array.isArray(body.posts)) throw new Error("Could not load stories");
      setData((d) => {
        const seen = new Set(d.posts.map((p) => p.id));
        const added = body.posts.filter((p) => !seen.has(p.id));
        return { ...d, posts: [...d.posts, ...added], hasMore: body.hasMore && added.length > 0 };
      });
      setPage(next);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  return (
    <>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {data.posts.map((p, i) => (
          <Fragment key={p.id}>
            {listAdPositions(data.posts.length).includes(i) ? <AdSlot className="sm:col-span-2 lg:col-span-3 my-0" /> : null}
            <BlogCard post={p} />
          </Fragment>
        ))}
      </div>
      <InfiniteSentinel
        hasMore={data.hasMore}
        batch={page}
        itemCount={data.posts.length}
        loading={loading}
        onLoadMore={loadMore}
        fallbackLabel="Show more stories"
      />
    </>
  );
}

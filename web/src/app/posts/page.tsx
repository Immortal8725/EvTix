import type { Metadata } from "next";
import { Suspense } from "react";
import { PostsFeed } from "@/components/posts-feed";

export const metadata: Metadata = {
  title: "Posts & Local Updates | Azantix",
  description: "Follow posts from Azantix members, shops, caterers, local service providers, and event organisers.",
  alternates: { canonical: "/posts" },
};

export default function PostsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-3xl py-10 text-sm text-muted">Loading posts…</div>}>
      <PostsFeed />
    </Suspense>
  );
}

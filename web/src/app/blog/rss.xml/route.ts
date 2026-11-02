import { fetchBlog } from "@/lib/server";
import { rssFeed } from "@/lib/blog";
import { canonicalOrigin } from "@/lib/seo";

export const revalidate = 600;

export async function GET() {
  const data = await fetchBlog();
  return new Response(rssFeed(data.posts, canonicalOrigin()), {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=600" },
  });
}

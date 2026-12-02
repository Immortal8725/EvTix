import type { MetadataRoute } from "next";
import { fetchBlogSitemap, fetchEvents } from "@/lib/server";
import { blogSitemapUrls } from "@/lib/blog";
import { sitemapEntries, canonicalOrigin } from "@/lib/seo";
import { fetchProfileSitemapUrls } from "@/lib/profiles";

export const revalidate = 600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let events: Awaited<ReturnType<typeof fetchEvents>> = [];
  try {
    events = await fetchEvents();
  } catch {
    events = [];
  }
  // No <lastmod> where the API gives no real modified date: a made-up "today" teaches Google to ignore it.
  const base = sitemapEntries(events);
  const have = new Set(base.map((e) => e.url));
  const profiles = (await fetchProfileSitemapUrls(canonicalOrigin()))
    .filter((url) => !have.has(url))
    .map((url) => ({ url, changeFrequency: "weekly" as const, priority: 0.6 }));
  // The blog index is thin (and noindex) until there is a story, so it joins the sitemap with the first one.
  const posts = blogSitemapUrls(await fetchBlogSitemap(), canonicalOrigin());
  const blog = (posts.length
    ? [
        { url: `${canonicalOrigin()}/blog`, lastModified: posts.reduce((a, p) => (p.lastModified > a ? p.lastModified : a), posts[0].lastModified), changeFrequency: "daily" as const, priority: 0.6 },
        ...posts.map((e) => ({ ...e, changeFrequency: "weekly" as const, priority: 0.5 })),
      ]
    : []
  ).filter((e) => !have.has(e.url));
  return [...base, ...profiles, ...blog];
}

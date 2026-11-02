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
  const now = new Date();
  const base = sitemapEntries(events).map((e) => ({ ...e, lastModified: now }));
  const have = new Set(base.map((e) => e.url));
  const profiles = (await fetchProfileSitemapUrls(canonicalOrigin()))
    .filter((url) => !have.has(url))
    .map((url) => ({ url, lastModified: now, changeFrequency: "weekly" as const, priority: 0.6 }));
  const blog = [
    { url: `${canonicalOrigin()}/blog`, lastModified: now, changeFrequency: "daily" as const, priority: 0.6 },
    ...blogSitemapUrls(await fetchBlogSitemap(), canonicalOrigin()).map((e) => ({ ...e, changeFrequency: "weekly" as const, priority: 0.5 })),
  ].filter((e) => !have.has(e.url));
  return [...base, ...profiles, ...blog];
}

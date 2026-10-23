import type { MetadataRoute } from "next";
import { fetchEvents } from "@/lib/server";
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
  return [...base, ...profiles];
}

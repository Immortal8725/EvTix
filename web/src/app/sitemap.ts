import type { MetadataRoute } from "next";
import { fetchEvents } from "@/lib/server";
import { sitemapEntries } from "@/lib/seo";

export const revalidate = 600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let events: Awaited<ReturnType<typeof fetchEvents>> = [];
  try {
    events = await fetchEvents();
  } catch {
    events = [];
  }
  return sitemapEntries(events).map((e) => ({ ...e, lastModified: new Date() }));
}

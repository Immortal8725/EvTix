import type { Metadata } from "next";
import { pageMeta } from "@/lib/page-meta";
import { ExploreBrowse, type ExploreEvent } from "@/components/explore-browse";
import { apiQuery, parseFilters } from "@/lib/explore";

const API = process.env.API_INTERNAL_URL || "http://127.0.0.1:18080";

export const metadata: Metadata = pageMeta({
  title: "Explore events in South Africa: tonight, this weekend, free and student events | Azantix",
  description: "Filter events by tonight, this weekend, free RSVP, student-only, your campus, near you, price, category and city.",
  path: "/explore",
});

type Page = { events: ExploreEvent[]; total: number; hasMore: boolean };

/** First page is rendered on the server and cached for a minute, so the first paint costs no extra request. */
async function firstPage(query: string): Promise<Page | null> {
  try {
    const res = await fetch(`${API}/api/v1/events/browse?${query}`, { next: { revalidate: 60 } });
    if (!res.ok) return null;
    return (await res.json()) as Page;
  } catch {
    return null;
  }
}

export default async function ExplorePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(raw)) if (typeof v === "string") params.set(k, v);
  const filters = parseFilters(params);
  // Location and "my campus" need the browser, so the server only pre-renders the rest.
  const serverFilters = { ...filters, near: false, campus: filters.campus === "mine" ? "" : filters.campus };
  const initial = await firstPage(apiQuery(serverFilters).query);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-4xl">Explore</h1>
        <p className="text-paper/70">Tap a few chips to find something on tonight, this weekend or right by your campus.</p>
      </div>
      <ExploreBrowse initialFilters={filters} initial={filters.near || filters.campus === "mine" ? null : initial} />
    </div>
  );
}

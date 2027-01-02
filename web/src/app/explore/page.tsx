import type { Metadata } from "next";
import { headers } from "next/headers";
import { pageMeta } from "@/lib/page-meta";
import { redirect } from "next/navigation";
import { DiscoveryNav, DiscoveryUnavailable, PublicDiscovery } from "@/components/public-discovery";
import { fetchPublicDiscovery, fetchPublicDiscoveryGeo } from "@/lib/public-discovery-server";
import { locationChoices } from "@/lib/public-discovery";
import { ExploreBrowse, type ExploreEvent } from "@/components/explore-browse";
import { ExploreGrid } from "@/components/explore-grid";
import { apiQuery, parseFilters } from "@/lib/explore";
import { detectIpLocation } from "@/lib/geo-ip";

const API = process.env.API_INTERNAL_URL || "http://127.0.0.1:18080";

export const metadata: Metadata = pageMeta({
  title: "Explore events and people in South Africa | Azantix",
  description: "Search upcoming South African events and find friends on Azantix.",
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
  const [raw, reqHeaders] = await Promise.all([searchParams, headers()]);
  if (raw.near === "1") redirect("/campus/nearby?view=near");
  const query = typeof raw.q === "string" ? raw.q.trim().slice(0, 140) : "";
  const ipLocation = detectIpLocation(reqHeaders);

  if (raw.view === "people") {
    const geo = await fetchPublicDiscoveryGeo(ipLocation);
    return (
      <ExploreGrid
        events={geo?.events ?? []}
        initialNearbyEvents={geo?.nearbyEvents ?? []}
        initialIpLocation={ipLocation}
        initialTab="people"
        initialQuery={query}
      />
    );
  }

  const advanced = raw.view === "filters" || Object.keys(raw).some((key) => ["when", "from", "to", "near", "free", "min", "max", "campus", "students", "cat"].includes(key));
  if (!advanced) {
    const mode = raw.view === "venue" ? "venue" : "search";
    if (mode === "search") {
      const geo = await fetchPublicDiscoveryGeo(ipLocation);
      return geo == null ? (
        <DiscoveryUnavailable />
      ) : (
        <ExploreGrid
          events={geo.events}
          initialNearbyEvents={geo.nearbyEvents}
          initialIpLocation={ipLocation}
          initialQuery={query}
        />
      );
    }
    const events = await fetchPublicDiscovery();
    const cityQuery = typeof raw.city === "string" ? raw.city.trim().toLowerCase() : "";
    const city = events ? locationChoices(events).cities.find((name) => name.toLowerCase() === cityQuery) : undefined;
    return (
      <div className="space-y-5">
        <div>
          <h1 className="font-display text-4xl">Find events by venue</h1>
          <p className="text-muted">Choose a city or town, then a venue with upcoming public events.</p>
        </div>
        <DiscoveryNav mode={mode} />
        {events == null ? <DiscoveryUnavailable />
          : <PublicDiscovery key={`${mode}:${query}:${city ?? ""}`} mode={mode} events={events} query={query} city={city} />}
      </div>
    );
  }
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(raw)) if (typeof v === "string") params.set(k, v);
  const parsed = parseFilters(params);
  const filters = { ...parsed, near: false, campus: parsed.campus === "mine" ? "mine" : "" };
  const [initial, catalog] = await Promise.all([filters.campus === "mine" ? null : firstPage(apiQuery(filters).query), fetchPublicDiscovery()]);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-4xl">More event filters</h1>
        <p className="text-paper/70">Filter by date, price or a verified campus.</p>
      </div>
      <DiscoveryNav mode="filters" />
      <ExploreBrowse cities={locationChoices(catalog ?? []).cities} initialFilters={filters} initial={initial} />
    </div>
  );
}

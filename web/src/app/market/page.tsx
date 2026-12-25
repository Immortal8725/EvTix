import type { Metadata } from "next";
import { Suspense } from "react";
import { pageMeta } from "@/lib/page-meta";
import { fetchPublicDiscovery } from "@/lib/public-discovery-server";
import { MarketBrowse } from "@/components/market-browse";

export const metadata: Metadata = pageMeta({
  title: "Azantix Market: Tickets, Churches, Activities, Food, Catering, Beauty, Services & Shops | Azantix",
  description:
    "Browse the Azantix Market by category: event tickets, churches and gospel events, activities and recurring events, food and drinks, catering and urgent event backup, beauty and grooming, skills and services, fashion and local shops across South Africa.",
  path: "/market",
});

export default async function MarketPage() {
  // Same anonymous published catalogue as Explore; shops load on the client like the /shops directory.
  const events = await fetchPublicDiscovery();
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl py-10 text-sm text-muted">Loading the Market…</div>}>
      <MarketBrowse initialEvents={events ?? []} />
    </Suspense>
  );
}

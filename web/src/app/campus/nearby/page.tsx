import type { Metadata } from "next";
import { DiscoveryNav, DiscoveryUnavailable, PublicDiscovery } from "@/components/public-discovery";
import { fetchPublicDiscovery } from "@/lib/public-discovery-server";

export const metadata: Metadata = {
  title: "Event map and nearby events | Azantix",
  description: "Find public events with real venue pins, or browse by city, town and venue.",
};

export default async function PublicMapPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const mode = raw.view === "near" ? "near" : "map";
  const events = await fetchPublicDiscovery();
  return (
    <div className="space-y-5">
      <h1 className="font-display text-4xl">{mode === "near" ? "Events near you" : "Event map"}</h1>
      <p className="text-muted">{mode === "near" ? "Find public events near your location." : "View public events at their recorded venue points. Events without pins are still listed."}</p>
      <DiscoveryNav mode={mode} />
      {events == null ? <DiscoveryUnavailable />
        : <PublicDiscovery key={mode} mode={mode} events={events} />}
    </div>
  );
}

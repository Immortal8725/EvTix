import { InfiniteList } from "@/components/infinite-list";
import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/page-meta";
import { Banner } from "@/components/banner";
import { notFound } from "next/navigation";
import { fetchVenue } from "@/lib/server";
import { when } from "@/lib/api";

export const dynamic = "force-dynamic";

// /v/{slug} is the short link; search should list /venue/{slug}.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await fetchVenue(slug);
  const name = data?.venue.name || "Venue";
  return pageMeta({
    title: `${name}: upcoming events and tickets | Azantix`,
    description: `Upcoming events at ${name}${data?.venue.city ? ` in ${data.venue.city}` : ""}, with tickets on Azantix.`,
    path: `/venue/${encodeURIComponent(slug)}`,
    index: !!data,
  });
}

export default async function VenuePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await fetchVenue(slug);
  if (!data) notFound();
  const { venue, events } = data;
  return (
    <div className="space-y-8">
      <div className="rounded-[1.5rem] border border-[var(--line)] p-8" style={{ boxShadow: `inset 0 0 0 1px ${venue.brandColor}55` }}>
        <p className="text-xs uppercase tracking-[0.2em]" style={{ color: venue.brandColor }}>
          White-label venue
        </p>
        <h1 className="mt-2 font-display text-6xl">{venue.name}</h1>
        <p className="mt-3 max-w-xl text-paper/70">{venue.tagline}</p>
        <p className="mt-2 text-sm text-paper/70">{venue.city}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <InfiniteList>
          {events.map((e) => (
          <Link key={e.id} href={`/events/${e.slug}`} className="card overflow-hidden hover:border-gold/40">
            <Banner src={e.bannerImageUrl} title={e.title} className="h-36" />
            <div className="p-4">
              <p className="text-xs text-gold">{when(e.startDateTime)}</p>
              <h2 className="font-display text-2xl">{e.title}</h2>
            </div>
          </Link>
        ))}
        </InfiniteList>
      </div>
    </div>
  );
}

import { EventBrowse } from "@/components/event-browse";
import { HomeSocialFeed } from "@/components/home-social-feed";
import { HomePostStrip } from "@/components/home-post-strip";
import { headers } from "next/headers";
import { HomeEventFeed } from "@/components/home-event-feed";
import { toFeedEvent } from "@/lib/home-feed";
import { DEFAULT_RADIUS_KM } from "@/lib/explore-interest";
import { detectIpLocation } from "@/lib/geo-ip";
import type { Metadata } from "next";
import Link from "next/link";
import { LoadError } from "@/components/states";
import { fetchEvents, fetchEventsGeo, fetchHero, fetchTrending } from "@/lib/server";
import { TrendingRow } from "@/components/trending-row";
import { HeroCarousel } from "@/components/hero-carousel";
import { pageMeta } from "@/lib/page-meta";
import { LANDINGS, WEEKLIES, jsonLdScript, organizationJsonLd } from "@/lib/seo";

const homeTitle = "Azantix – event tickets in South Africa: gigs, church & campus events";
const homeDescription =
  "Find and buy tickets for events in Pretoria, Johannesburg, Cape Town and Durban. Pay by card, EFT or Capitec Pay; tickets scan even when the signal drops.";

export const metadata: Metadata = pageMeta({ title: homeTitle, description: homeDescription, path: "/" });

export const dynamic = "force-dynamic";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const [sp, reqHeaders] = await Promise.all([searchParams, headers()]);
  const initialQuery = (typeof sp.q === "string" ? sp.q : "").slice(0, 80);
  const ipLocation = detectIpLocation(reqHeaders);
  let events: Awaited<ReturnType<typeof fetchEvents>> = [];
  let feedEvents: Awaited<ReturnType<typeof fetchEvents>> = [];
  let feedNearby: Awaited<ReturnType<typeof fetchEvents>> = [];
  let loadError = "";
  const heroPromise = fetchHero();
  const trendingPromise = fetchTrending();
  const geoPromise = ipLocation
    ? fetchEventsGeo({
        lat: ipLocation.lat,
        lng: ipLocation.lng,
        radiusKm: DEFAULT_RADIUS_KM,
        city: ipLocation.city,
        includeNearby: true,
      }).catch(() => null)
    : Promise.resolve(null);
  try {
    events = await fetchEvents();
  } catch (e) {
    loadError = e instanceof Error ? e.message : "Could not load events";
  }
  const [hero, trending, geo] = await Promise.all([heroPromise, trendingPromise, geoPromise]);
  if (geo) {
    feedEvents = geo.events;
    feedNearby = geo.nearbyEvents;
  } else {
    feedEvents = events;
  }

  return (
    <div>
      <div id="home-welcome-slot" />
      <HomePostStrip />
      {!loadError && (
        <HomeEventFeed
          events={feedEvents.map(toFeedEvent)}
          initialNearbyEvents={feedNearby.map(toFeedEvent)}
          initialIpLocation={ipLocation}
        />
      )}
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 md:space-y-10">
      <HomeSocialFeed />
      {hero.length > 0 && (
        <HeroCarousel
          slides={hero.map((e) => ({
            id: e.id,
            slug: e.slug,
            title: e.title,
            bannerImageUrl: e.bannerImageUrl as string,
            startDateTime: e.startDateTime,
            venueName: e.venueName,
            city: e.city,
            featured: !!e.featured,
            listingType: e.listingType,
          }))}
        />
      )}
      <section>
        <p className="text-xs uppercase tracking-[0.28em] text-gold">South African event tickets</p>
        <h1 className="mt-2 max-w-3xl font-display text-3xl leading-tight md:text-6xl">Get in. Even when the tower goes down.</h1>
        <p className="mt-2 max-w-xl text-sm text-paper/75 md:text-base">
          Pay with Capitec Pay, PayShap, EFT or card. Tickets scan offline, print, or come by SMS.
        </p>
      </section>
      <TrendingRow events={trending} />
      {loadError ? <LoadError message={loadError} /> : <EventBrowse events={events} initialQuery={initialQuery} searchId="event-search" />}
      <section className="card p-5 text-sm text-paper/75">
        <h2 className="font-display text-xl text-paper">Why people use Azantix</h2>
        <ul className="mt-3 space-y-1.5">
          <li>Join the waiting list when a show sells out</li>
          <li>Split the cost with friends or your stokvel</li>
          <li>Resell at face value if you can&apos;t make it</li>
          <li>Student prices with your campus email</li>
          <li>No smartphone? Print your ticket or get it by SMS</li>
        </ul>
      </section>
      <nav aria-label="Browse by place and type" className="text-sm">
        <h2 className="font-display text-2xl">Browse events</h2>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
          {[...LANDINGS.map((l) => ({ path: l.path, name: l.name })), ...WEEKLIES.map((w) => ({ path: w.path, name: `${w.city} this weekend` }))].map((l) => (
            <li key={l.path}>
              <Link className="text-gold underline" href={l.path}>
                {l.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(organizationJsonLd()) }} />
    </div>
  );
}

import { EventBrowse } from "@/components/event-browse";
import { HomeSocialFeed } from "@/components/home-social-feed";
import { HomeEventFeed } from "@/components/home-event-feed";
import type { FeedEvent } from "@/lib/home-feed";
import type { Metadata } from "next";
import Link from "next/link";
import { LoadError } from "@/components/states";
import { fetchEvents, fetchHero, fetchTrending } from "@/lib/server";
import { TrendingRow } from "@/components/trending-row";
import { HeroCarousel } from "@/components/hero-carousel";
import { LANDINGS, WEEKLIES, jsonLdScript, organizationJsonLd } from "@/lib/seo";

const homeTitle = "Azantix – event tickets in South Africa: gigs, church & campus events";
const homeDescription =
  "Find and buy tickets for events in Pretoria, Johannesburg, Cape Town and Durban. Pay by card, EFT or Capitec Pay; tickets scan even when the signal drops.";

export const metadata: Metadata = {
  title: { absolute: homeTitle },
  description: homeDescription,
  alternates: { canonical: "/" },
  openGraph: { title: homeTitle, description: homeDescription, url: "/", type: "website", siteName: "Azantix", locale: "en_ZA" },
  twitter: { card: "summary_large_image", title: homeTitle, description: homeDescription },
};

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let events: Awaited<ReturnType<typeof fetchEvents>> = [];
  let loadError = "";
  const heroPromise = fetchHero();
  const trendingPromise = fetchTrending();
  try {
    events = await fetchEvents();
  } catch (e) {
    loadError = e instanceof Error ? e.message : "Could not load events";
  }
  const hero = await heroPromise;
  const trending = await trendingPromise;

  return (
    <div>
      {!loadError && (
        <HomeEventFeed
          events={events.map(
            (e): FeedEvent => ({
              id: e.id,
              slug: e.slug,
              title: e.title,
              startDateTime: e.startDateTime,
              venueName: e.venueName,
              city: e.city,
              bannerImageUrl: e.bannerImageUrl,
              currency: e.currency,
              soldOut: e.soldOut,
              ticketTypes: (e.ticketTypes || []).map((t) => ({ price: t.price, soldOut: t.soldOut })),
              listingType: e.listingType,
              externalTicketUrl: e.externalTicketUrl,
              externalTicketLabel: e.externalTicketLabel,
              organizer: e.organizer
                ? { id: e.organizer.id, businessName: e.organizer.businessName, slug: e.organizer.slug, followerCount: e.organizer.followerCount }
                : null,
            }),
          )}
        />
      )}
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 md:space-y-10">
      {!loadError && (
        <a
          href="#event-search"
          className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line bg-input px-4 text-sm font-semibold text-paper md:hidden"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" />
          </svg>
          Search events
        </a>
      )}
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
      {loadError ? <LoadError message={loadError} /> : <EventBrowse events={events} searchId="event-search" />}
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

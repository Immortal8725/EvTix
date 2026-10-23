import { EventBrowse } from "@/components/event-browse";
import type { Metadata } from "next";
import Link from "next/link";
import { fetchEvents } from "@/lib/server";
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
  try {
    events = await fetchEvents();
  } catch (e) {
    loadError = e instanceof Error ? e.message : "Could not load events";
  }

  return (
    <div className="space-y-10">
      <section className="grid gap-8 md:grid-cols-[1.2fr_.8fr] md:items-end">
        <div>
          <p className="text-xs uppercase tracking-[0.28em] text-gold">South African event tickets</p>
          <h1 className="mt-3 max-w-3xl font-display text-5xl leading-[0.95] md:text-7xl">
            Get in. Even when the tower goes down.
          </h1>
          <p className="mt-5 max-w-xl text-paper/70">
            Gigs, church events, campus nights and sport across South Africa. Pay by card, EFT, Capitec Pay or SnapScan.
            Your ticket works even when the signal drops, and you can print it or get it by SMS.
          </p>
        </div>
        <div className="card p-5 text-sm text-paper/75">
          <p className="font-display text-xl text-paper">Why people use Azantix</p>
          <ul className="mt-3 space-y-1.5">
            <li>Join the waiting list when a show sells out</li>
            <li>Split the cost with friends or your stokvel</li>
            <li>Resell at face value if you can&apos;t make it</li>
            <li>Student prices with your campus email</li>
            <li>No smartphone? Print your ticket or get it by SMS</li>
          </ul>
        </div>
      </section>
      {loadError ? <p className="text-danger">{loadError}</p> : <EventBrowse events={events} />}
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
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(organizationJsonLd()) }} />
    </div>
  );
}

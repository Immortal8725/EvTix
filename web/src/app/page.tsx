import { EventBrowse } from "@/components/event-browse";
import { fetchEvents } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let events = [];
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
            Sell GA, VIP and Early Bird. Take card, Instant EFT and SnapScan. Deliver tickets on WhatsApp.
            Scan offline at the gate. Pay organisers in 24 hours.
          </p>
        </div>
        <div className="card p-5 text-sm text-paper/75">
          <p className="font-display text-xl text-paper">MVP that actually sells tickets</p>
          <ul className="mt-3 space-y-1.5">
            <li>Atomic holds so you cannot oversell</li>
            <li>Rotating QR + duplicate-scan block</li>
            <li>Split the bill with the group</li>
            <li>Waitlist when a payment fails</li>
          </ul>
        </div>
      </section>
      {loadError ? <p className="text-ember">{loadError}</p> : <EventBrowse events={events} />}
    </div>
  );
}

import { EventBrowse } from "@/components/event-browse";
import { fetchEvents } from "@/lib/server";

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
            Sell across South Africa, Lagos and Nairobi. Card, EFT, SnapScan, 1Voucher, Paystack, M-Pesa, PayJustNow.
            Tickets on WhatsApp. Scan QR or tap NFC when the tower dies. Pay organisers in 24 hours, hold 20% until 48h after the show.
          </p>
        </div>
        <div className="card p-5 text-sm text-paper/75">
          <p className="font-display text-xl text-paper">Phase 1–4 on one stack</p>
          <ul className="mt-3 space-y-1.5">
            <li>Holds, waitlist, split pay, resale cap</li>
            <li>Campus .ac.za gate + stokvel pools</li>
            <li>Azantix crew roster — hire, bid, or show interest</li>
            <li>Live heat map + NFC wristband tap</li>
          </ul>
        </div>
      </section>
      {loadError ? <p className="text-danger">{loadError}</p> : <EventBrowse events={events} />}
    </div>
  );
}

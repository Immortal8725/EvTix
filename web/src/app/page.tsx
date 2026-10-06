import { AxMark } from "@/components/brand-mark";
import { EventBrowse } from "@/components/event-browse";
import { VipPass } from "@/components/vip-pass";
import { fetchEvents } from "@/lib/server";
import { siteUrl } from "@/lib/site";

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
    <div className="space-y-12">
      <section className="relative overflow-hidden rounded-[1.75rem] border border-[rgba(212,175,55,0.38)] bg-[#101010] px-5 py-8 shadow-[0_0_80px_rgba(212,175,55,0.08)] md:px-10 md:py-12">
        <div className="pointer-events-none absolute -left-16 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(212,175,55,0.28),transparent_68%)]" />
        <div className="relative grid items-center gap-10 lg:grid-cols-[1.05fr_.95fr]">
          <div>
            <div className="flex items-center gap-4">
              <AxMark className="h-[4.5rem] w-[4.5rem] shrink-0" title="Azantix" />
              <div>
                <p className="font-display text-3xl tracking-[0.22em] md:text-4xl">AZANTIX</p>
                <div className="mt-2 h-px w-44 bg-gradient-to-r from-gold to-transparent" />
                <p className="mt-2 text-[10px] tracking-[0.26em] text-champagne">EVENT ACTIVITIES & TICKET SELLING</p>
              </div>
            </div>
            <p className="mt-8 text-xs tracking-[0.34em] text-gold">ACCESS, ELEVATED.</p>
            <h1 className="mt-3 max-w-xl font-display text-5xl leading-[0.95] md:text-6xl">
              Get in. Even when the tower goes down.
            </h1>
            <p className="mt-5 max-w-xl text-champagne">
              Sell across South Africa, Lagos and Nairobi. Card, EFT, SnapScan, 1Voucher, Paystack, M-Pesa, PayJustNow.
              Tickets on WhatsApp. Scan QR or tap NFC when the tower dies. Pay organisers in 24 hours, hold 20% until 48h after the show.
            </p>
            <ul className="mt-6 grid gap-2 text-sm text-paper/90 sm:grid-cols-2">
              <li className="ticket-foil px-3 py-2">Holds, waitlist, split pay, resale cap</li>
              <li className="ticket-foil px-3 py-2">Campus .ac.za gate + stokvel pools</li>
              <li className="ticket-foil px-3 py-2">Azantix crew roster — hire, bid, or show interest</li>
              <li className="ticket-foil px-3 py-2">Live heat map + NFC wristband tap</li>
            </ul>
          </div>
          <div className="mx-auto w-full max-w-sm">
            <VipPass value={siteUrl} access="VIP ACCESS" caption="ACCESS, ELEVATED." />
          </div>
        </div>
      </section>
      {loadError ? <p className="text-danger">{loadError}</p> : <EventBrowse events={events} />}
    </div>
  );
}

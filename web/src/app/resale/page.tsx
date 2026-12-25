import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/page-meta";
import { Ticket } from "lucide-react";
import { fetchResale } from "@/lib/server";
import { Marketplace } from "@/components/marketplace";

export const metadata: Metadata = pageMeta({
  title: "Resale tickets at face value in South Africa | Azantix",
  description: "Buy tickets other fans can no longer use, at face value, with the ticket transferred to you safely on Azantix.",
  path: "/resale",
});

/** Marketplace as an Azantix identity screen: a profile-style header with counts, then the listings as an Explore-style poster grid. */
export default async function ResalePage() {
  let listings: Awaited<ReturnType<typeof fetchResale>> = [];
  let error = "";
  try {
    listings = await fetchResale();
  } catch {
    error = "Marketplace is offline right now.";
  }
  const events = new Set(listings.map((l) => l.event.id)).size;
  return (
    <div className="-mx-4 -mt-6 w-auto max-w-3xl md:mx-auto">
      <header className="px-4 pb-3 pt-2">
        <div className="flex items-center gap-6">
          <span className="flex size-20 shrink-0 items-center justify-center rounded-full bg-gold p-0.5" aria-hidden="true">
            <span className="flex size-full items-center justify-center rounded-full border-2 border-[var(--bg)] bg-input text-paper">
              <Ticket className="size-8" />
            </span>
          </span>
          <div className="flex flex-1 justify-around text-center">
            <p className="text-sm"><span className="block text-lg font-semibold text-paper">{error ? "–" : listings.length}</span><span className="text-muted">{listings.length === 1 ? "listing" : "listings"}</span></p>
            <p className="text-sm"><span className="block text-lg font-semibold text-paper">{error ? "–" : events}</span><span className="text-muted">{events === 1 ? "event" : "events"}</span></p>
          </div>
        </div>
        <h1 className="mt-3 text-base font-semibold text-paper">Marketplace</h1>
        <p className="text-sm text-paper">Official resale from fans who can no longer make it. Every ticket gets a fresh code for the buyer.</p>
        <details className="text-sm text-muted">
          <summary className="inline-flex min-h-8 cursor-pointer items-center font-semibold text-gold">How official resale works</summary>
          <p className="pb-1">
            Fan resale is at face value unless the organiser allows a little more, never above 10%. People on the sold-out waiting list get first dibs for 15 minutes. Seller QR is revoked on sale. Buyer gets a fresh rotating code. No screenshot double-spend.
          </p>
        </details>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Link href="/tickets" className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[var(--surface)] text-sm font-semibold text-paper hover:opacity-90">List a ticket</Link>
          <Link href="/explore" className="inline-flex min-h-10 items-center justify-center rounded-lg bg-action text-sm font-semibold text-action-fg hover:bg-action-2">Find events</Link>
        </div>
      </header>

      {error ? (
        <p role="alert" className="px-6 py-10 text-center text-sm text-danger">{error}</p>
      ) : (
        <Marketplace listings={listings} />
      )}
      <p className="px-4 py-4 text-sm text-muted">
        Have a ticket you cannot use? Open <Link href="/tickets" className="font-semibold text-gold">My tickets</Link> and list it.
      </p>
    </div>
  );
}

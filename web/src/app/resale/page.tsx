import Link from "next/link";
import { fetchResale } from "@/lib/server";
import { Marketplace } from "@/components/marketplace";

export default async function ResalePage() {
  let listings: Awaited<ReturnType<typeof fetchResale>> = [];
  let error = "";
  try {
    listings = await fetchResale();
  } catch {
    error = "Marketplace is offline right now.";
  }
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Official resale</p>
        <h1 className="font-display text-5xl">Tickets going cheap — not scalped</h1>
        <p className="mt-2 max-w-2xl text-paper/65">
          Fan resale is at face value unless the organiser allows a little more, never above 10%. People on the sold-out waiting list get first dibs for 15 minutes. Seller QR is revoked on sale. Buyer gets a fresh rotating code. No screenshot double-spend.
        </p>
      </div>
      {error ? <p className="text-danger">{error}</p> : <Marketplace listings={listings} />}
      <p className="text-sm text-paper/50">
        Have a ticket you cannot use? Open <Link href="/tickets" className="text-gold">My tickets</Link> and list it.
      </p>
    </div>
  );
}

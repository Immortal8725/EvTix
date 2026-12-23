import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/page-meta";
import { fetchResale } from "@/lib/server";
import { Marketplace } from "@/components/marketplace";

export const metadata: Metadata = pageMeta({
  title: "Resale tickets at face value in South Africa | Azantix",
  description: "Buy tickets other fans can no longer use, at face value, with the ticket transferred to you safely on Azantix.",
  path: "/resale",
});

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
        <h1 className="text-2xl font-semibold">Marketplace</h1>
        <details className="mt-2 max-w-2xl text-sm text-paper/70"><summary className="min-h-8 cursor-pointer font-semibold text-gold">How official resale works</summary><p className="mt-1">
          Fan resale is at face value unless the organiser allows a little more, never above 10%. People on the sold-out waiting list get first dibs for 15 minutes. Seller QR is revoked on sale. Buyer gets a fresh rotating code. No screenshot double-spend.
        </p></details>
      </div>
      {error ? <p className="text-danger">{error}</p> : <Marketplace listings={listings} />}
      <p className="text-sm text-paper/70">
        Have a ticket you cannot use? Open <Link href="/tickets" className="text-gold">My tickets</Link> and list it.
      </p>
    </div>
  );
}

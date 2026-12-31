import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { fetchStokvels } from "@/lib/server";
import { zar } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function StokvelsPage() {
  const pools = await fetchStokvels();
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Community savings</p>
        <h1 className="font-display text-5xl">Stokvel ticket pools</h1>
        <p className="mt-2 max-w-2xl text-paper/70">
          Pool EFT and 1Voucher over weeks. When the pot hits face value, buy as a group before the waitlist eats it.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <InfiniteList>
          {pools.map((s) => (
          <Link key={s.id} href={`/stokvels/${s.id}`} className="card p-5 hover:border-gold/40">
            <h2 className="font-display text-3xl">{s.name}</h2>
            <p className="text-sm text-paper/70">{s.event.title}</p>
            <p className="mt-3 text-gold">
              {zar(s.pooled)} / {zar(s.targetAmount)}
            </p>
          </Link>
        ))}
        </InfiniteList>
      </div>
      {!pools.length && <p className="text-paper/70">No open pools. Start one from an event page.</p>}
    </div>
  );
}

import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { fetchJobs } from "@/lib/server";
import { zar } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function VendorsPage() {
  const jobs = await fetchJobs();
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Company briefs</p>
        <h1 className="font-display text-5xl">Sound desks and other vendors</h1>
        <p className="mt-2 max-w-2xl text-paper/70">
          A company bids on an organiser brief. Funds lock until load-in and doors are signed off. People who work the show join the Azantix crew roster.
        </p>
      </div>
      <div className="space-y-3">
        <InfiniteList>
          {jobs.map((j) => (
          <Link key={j.id} href={`/vendors/${j.id}`} className="card block p-5 hover:border-gold/40">
            <p className="text-xs uppercase text-gold">{j.trade}</p>
            <h2 className="font-display text-3xl">{j.title}</h2>
            <p className="mt-1 text-sm text-paper/70">{j.description}</p>
            <p className="mt-3 text-sm">
              Budget {zar(j.budget)} · {j.bidCount === 1 ? "1 quote" : `${j.bidCount} quotes`} · {j.status}
            </p>
          </Link>
        ))}
        </InfiniteList>
        {!jobs.length && <p className="text-paper/70">No open briefs. Organisers post from the dashboard.</p>}
        <p className="text-sm"><Link href="/vendor" className="text-gold">Vendor? Open your portal to quote →</Link></p>
      </div>
    </div>
  );
}

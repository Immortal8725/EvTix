import Link from "next/link";
import { fetchJobs } from "@/lib/server";
import { zar } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function JobsPage() {
  const jobs = await fetchJobs();
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Services marketplace</p>
        <h1 className="font-display text-5xl">Sound, security, light — bid in escrow</h1>
        <p className="mt-2 max-w-2xl text-paper/65">
          Organisers post a brief. Verified vendors bid. Funds lock until load-in and doors are signed off. Demo vendor: 0825555555.
        </p>
      </div>
      <div className="space-y-3">
        {jobs.map((j) => (
          <Link key={j.id} href={`/jobs/${j.id}`} className="card block p-5 hover:border-gold/40">
            <p className="text-xs uppercase text-gold">{j.trade}</p>
            <h2 className="font-display text-3xl">{j.title}</h2>
            <p className="mt-1 text-sm text-paper/60">{j.description}</p>
            <p className="mt-3 text-sm">
              Budget {zar(j.budget)} · {j.bidCount} bid(s) · {j.status}
            </p>
          </Link>
        ))}
        {!jobs.length && <p className="text-paper/55">No open briefs. Organisers post from the dashboard.</p>}
      </div>
    </div>
  );
}

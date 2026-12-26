import Link from "next/link";
import { Sparkles } from "lucide-react";

/**
 * Organiser-side bridge from Event Crew (Gigs) shift staffing to the public Services directory.
 * Crew hires people for shifts; Services is where organisers book full vendor packages.
 */
export function ServicesBridgeBanner({ className = "" }: { className?: string }) {
  return (
    <aside
      data-testid="crew-services-bridge"
      aria-label="Services"
      className={
        "flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-line bg-[var(--surface)] px-3.5 py-2.5 text-sm text-muted " +
        className
      }
    >
      <span className="inline-flex items-center gap-2">
        <Sparkles className="size-4 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
        Need a full vendor package (catering, decor, DJ, photography)?
      </span>
      <Link href="/services" className="font-semibold text-[var(--gold-text)] hover:underline">
        Browse Services →
      </Link>
    </aside>
  );
}

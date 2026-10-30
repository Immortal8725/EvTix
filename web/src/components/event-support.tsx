import Link from "next/link";

/** Every event page shows where to get help, from the organiser or from Azantix. */
export function EventSupport({ eventId, organiser }: { eventId: string; organiser?: { businessName?: string; slug?: string } | null }) {
  return (
    <section className="card mt-8 space-y-2 p-5" aria-labelledby="help-title">
      <h2 id="help-title" className="font-display text-2xl">Need help with this event?</h2>
      <p className="text-sm text-paper/80">
        Questions about the line-up, venue or access go to {organiser?.businessName || "the organiser"}. Anything about your tickets, payment or a refund,
        we handle.
      </p>
      <div className="flex flex-wrap gap-3 text-sm">
        <Link href={`/help?event=${eventId}#contact`} className="font-semibold text-gold underline">
          Contact Azantix support
        </Link>
        <Link href="/help" className="text-gold underline">
          Help centre
        </Link>
        {organiser?.slug && (
          <Link href={`/o/${organiser.slug}`} className="text-gold underline">
            About {organiser.businessName}
          </Link>
        )}
      </div>
    </section>
  );
}

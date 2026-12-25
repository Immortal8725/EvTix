import { T } from "@/lib/i18n";
import { externalLabel, isExternal, safeTicketUrl, type ExternalFields } from "@/lib/listing";

type Props = ExternalFields & { title: string; ended?: boolean; cancelled?: boolean; sourceNote?: string | null };

/** Ticket box for an external listing: a link to the official seller, never an Azantix checkout. */
export function ExternalTickets({ title, ended, cancelled, sourceNote, ...e }: Props) {
  if (!isExternal(e)) return null;
  const href = safeTicketUrl(e.externalTicketUrl);
  const label = externalLabel(e);
  const closed = ended || cancelled;
  return (
    <div className="card space-y-3 p-5">
      <p className="text-xs uppercase tracking-[0.2em] text-gold">
        <T k="event.listedOnly" />
      </p>
      <h2 className="font-display text-3xl">Tickets</h2>
      <p className="text-sm text-paper/80">
        <T k="event.soldElsewhere" />
      </p>
      {closed ? (
        <span aria-disabled="true" className="inline-flex rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-muted">
          {cancelled ? "Event cancelled" : "Event ended"}
        </span>
      ) : href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer nofollow"
          aria-label={`${label} for ${title} (opens the official seller in a new tab)`}
          className="inline-flex items-center gap-1 rounded-full bg-action px-5 py-2.5 text-sm font-semibold text-action-fg hover:bg-action-hover"
        >
          {label} <span aria-hidden="true">↗</span>
        </a>
      ) : (
        <p className="text-sm text-muted">The ticket link isn&apos;t available right now.</p>
      )}
      <p className="text-xs text-muted">
        Prices, refunds and entry rules are set by the seller. Check them on their site before you pay.
        {sourceNote ? ` Details from: ${sourceNote}` : ""}
      </p>
    </div>
  );
}

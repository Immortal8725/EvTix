"use client";

"use client";

import { money } from "@/lib/api";
import { useChromeProps } from "@/lib/use-auto-hide-chrome";
import { ticketBar } from "@/lib/listing";

type Props = {
  from: number | null;
  currency: string;
  status?: string;
  soldOut?: boolean;
  startDateTime: string;
  endDateTime?: string;
  listingType?: string | null;
  externalTicketUrl?: string | null;
  externalTicketLabel?: string | null;
};

/** Phone-only bar. It never offers tickets for an event that is over, cancelled or sold out. */
export function StickyTickets({ from, currency, ...e }: Props) {
  const chrome = useChromeProps("bottom-raised");
  const bar = ticketBar(e, from == null ? null : money(from, currency));
  return (
    <div {...chrome} className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 border-t border-line bg-page/95 px-4 py-3 backdrop-blur md:bottom-0 md:hidden">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted">{bar.label}</p>
        {bar.disabled ? (
          <span aria-disabled="true" className="rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-muted">
            {bar.cta}
          </span>
        ) : (
          <a
            href={bar.href}
            {...(bar.external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}
            className="rounded-full bg-action px-5 py-2.5 text-sm font-semibold text-action-fg"
          >
            {bar.cta}
            {bar.external ? <span aria-hidden="true"> ↗</span> : null}
          </a>
        )}
      </div>
    </div>
  );
}

import Link from "next/link";
import { CalendarClock, LifeBuoy, Receipt, RotateCcw, ShieldCheck } from "lucide-react";
import { supportEmail } from "@/lib/site";

/**
 * Payouts & Settlement explained in plain South African English for organisers and for
 * Shop / Service / Restaurant owners. Schedule, fees, Paystack processing and refunds only.
 */
export function PayoutsSettlementInfo({ audience = "organiser" }: { audience?: "organiser" | "listing" }) {
  const organiser = audience === "organiser";
  return (
    <section
      aria-labelledby={"payouts-settlement-" + audience}
      data-testid="payouts-settlement"
      className="rounded-2xl border border-line bg-card p-4 sm:p-5"
    >
      <div className="flex items-center gap-2">
        <ShieldCheck className="size-5 text-[var(--gold-text)]" aria-hidden="true" />
        <h2 id={"payouts-settlement-" + audience} className="font-display text-xl text-paper">
          Payouts &amp; Settlement
        </h2>
      </div>
      <p className="mt-1 text-sm text-muted">
        {organiser
          ? "How money from your ticket sales reaches you, in plain terms."
          : "How payments, bookings and refunds work for your listing, in plain terms."}
      </p>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-line bg-[var(--surface)] p-3">
          <dt className="flex items-center gap-1.5 text-sm font-semibold text-paper">
            <Receipt className="size-4 text-[var(--gold-text)]" aria-hidden="true" /> Payments through Paystack
          </dt>
          <dd className="mt-1 text-sm text-muted">
            Buyers pay securely through Paystack. Azantix never sees or stores card details, and a sale only counts once
            Paystack confirms the payment.
          </dd>
        </div>
        <div className="rounded-xl border border-line bg-[var(--surface)] p-3">
          <dt className="flex items-center gap-1.5 text-sm font-semibold text-paper">
            <CalendarClock className="size-4 text-[var(--gold-text)]" aria-hidden="true" /> Settlement timing
          </dt>
          <dd className="mt-1 text-sm text-muted">
            {organiser
              ? "80% of your ticket revenue is settled 24 hours after each sale. The other 20% is kept back as a reserve and settled 48 hours after your event ends, once refunds and chargebacks are sorted."
              : "Quote requests, bookings and table reservations are free to receive and are settled directly between you and your customer. If you sell tickets to an event on Azantix, the organiser settlement schedule applies."}
          </dd>
        </div>
        <div className="rounded-xl border border-line bg-[var(--surface)] p-3">
          <dt className="flex items-center gap-1.5 text-sm font-semibold text-paper">
            <Receipt className="size-4 text-[var(--gold-text)]" aria-hidden="true" /> Fees
          </dt>
          <dd className="mt-1 text-sm text-muted">
            {organiser
              ? "The Azantix booking fee is paid by the buyer and shown before they pay. It is not taken from your ticket price unless you chose to cover it yourself."
              : "Listing your Restaurant, Shop, Service or Church on Azantix and receiving requests is free. Any ticket booking fee is shown to the buyer before they pay."}
          </dd>
        </div>
        <div className="rounded-xl border border-line bg-[var(--surface)] p-3">
          <dt className="flex items-center gap-1.5 text-sm font-semibold text-paper">
            <RotateCcw className="size-4 text-[var(--gold-text)]" aria-hidden="true" /> Refunds &amp; cancellations
          </dt>
          <dd className="mt-1 text-sm text-muted">
            {organiser
              ? "Your event's refund policy sets when buyers can ask for a refund. If you cancel an event, settlements pause and buyers are refunded in full first, fees included. If an event moves, buyers can keep their ticket or ask for a full refund within the window you announce."
              : "Cancellations for bookings and reservations are arranged directly with your customer. Ticket refunds follow the organiser's refund policy, and cancelled events are refunded in full."}
          </dd>
        </div>
      </dl>
      <p className="mt-4 flex flex-wrap items-center gap-1.5 text-sm text-muted">
        <LifeBuoy className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
        Questions about a settlement or refund? Email{" "}
        <a className="font-semibold text-[var(--gold-text)] hover:underline" href={"mailto:" + supportEmail}>
          {supportEmail}
        </a>{" "}
        or visit{" "}
        <Link href="/support" className="font-semibold text-[var(--gold-text)] hover:underline">
          Support
        </Link>
        . Read the{" "}
        <Link href="/refund-policy" className="font-semibold text-[var(--gold-text)] hover:underline">
          Refund &amp; Cancellation policy
        </Link>
        .
      </p>
    </section>
  );
}

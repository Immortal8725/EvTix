import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/page-meta";
import { supportEmail } from "@/lib/site";
import { LegalDraftNotice } from "@/components/legal-draft";

export const metadata: Metadata = pageMeta({
  title: "Refund & Cancellation policy | Azantix",
  description: "How refunds and cancellations work on Azantix: organiser-set refund windows, cancelled and postponed events, RSVPs, table reservations and service fees.",
  path: "/refund-policy",
});

const sections: { h: string; p: string[] }[] = [
  {
    h: "1. Refund windows set by the organiser",
    p: [
      "Each event shows the organiser's refund policy, including the refund window (for example, a full refund up to 48 hours before doors). If you ask for a refund inside that window, you get the ticket price back through the way you paid.",
      "Outside the organiser's refund window, tickets are normally not refundable, unless the event is cancelled or moved, or the law says otherwise.",
    ],
  },
  {
    h: "2. Cancelled events",
    p: [
      "If an event is cancelled, every buyer is refunded automatically and in full, including the Azantix booking fee, through the original payment method.",
    ],
  },
  {
    h: "3. Postponed or moved events",
    p: [
      "If an event moves to a new date, your ticket stays valid for the new date. You can also choose a full refund within the refund window announced for that change. You can see and track this under My refunds.",
    ],
  },
  {
    h: "4. Service and booking fees",
    p: [
      "When you cancel within the organiser's refund window, the ticket price is refunded. The Azantix booking fee is a service fee for processing the order and is non-refundable, except when the event is cancelled or moved, or where the Consumer Protection Act requires a refund.",
    ],
  },
  {
    h: "5. RSVPs, table seating and restaurant reservations",
    p: [
      "RSVPs, table seating and restaurant table reservations on Azantix are free. There is nothing to refund. You can change or cancel your RSVP or reservation from the event or restaurant page, and we ask that you let the host or restaurant know if you can no longer make it.",
    ],
  },
  {
    h: "6. Shops, Services, Restaurants and quote requests",
    p: [
      "Quote requests and booking requests sent to Shops, Services and Restaurants are agreements between you and that business. Cancellations, deposits and refunds for that work follow the terms the business gives you, together with your rights under the Consumer Protection Act.",
    ],
  },
  {
    h: "7. How long a refund takes",
    p: [
      "Approved refunds go back through the original payment method, which is processed by Paystack. They normally reach you within a few business days, depending on your card issuer or payment provider. You can follow each refund in My refunds.",
    ],
  },
];

export default function RefundPolicyPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-6">
      <p className="text-xs uppercase tracking-[0.2em] text-gold">Refunds</p>
      <h1 className="font-display text-5xl">Refund &amp; Cancellation policy</h1>
      <LegalDraftNotice />
      {sections.map((s) => (
        <section key={s.h} className="card space-y-2 p-5">
          <h2 className="font-display text-2xl">{s.h}</h2>
          {s.p.map((t) => (
            <p key={t} className="text-sm text-paper/75">{t}</p>
          ))}
        </section>
      ))}
      <p className="text-sm text-paper/75">
        <Link href="/refunds" className="text-gold hover:underline">Track my refunds</Link>
        {" · "}
        <Link href="/terms" className="text-gold hover:underline">Terms of use</Link>
        {" · "}
        <Link href="/privacy" className="text-gold hover:underline">Privacy notice</Link>
      </p>
      <p className="text-sm text-paper/75">
        Questions: <a className="text-gold hover:underline" href={"mailto:" + supportEmail}>{supportEmail}</a>.
      </p>
    </article>
  );
}

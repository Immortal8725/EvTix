import { pageMeta } from "@/lib/page-meta";
import type { Metadata } from "next";
import { BUYER_FAQS, ORGANISER_FAQS, type Faq } from "@/lib/help";
import { SupportForm } from "./support-form";

export const metadata: Metadata = pageMeta({
  title: "Help centre: tickets, refunds and selling on Azantix | Azantix",
  description: "Answers about tickets, refunds, seats and selling on Azantix, and a way to reach our support team.",
  path: "/help",
});

function FaqList({ title, faqs }: { title: string; faqs: Faq[] }) {
  return (
    <section className="space-y-2" aria-label={title}>
      <h2 className="font-display text-3xl">{title}</h2>
      {faqs.map((f) => (
        <details key={f.q} className="card group p-4">
          <summary className="cursor-pointer list-none font-semibold">
            <span className="mr-2 inline-block text-gold transition-transform group-open:rotate-90" aria-hidden>›</span>
            {f.q}
          </summary>
          <p className="mt-2 text-paper/85">{f.a}</p>
        </details>
      ))}
    </section>
  );
}

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Help centre</p>
        <h1 className="font-display text-5xl">How can we help?</h1>
        <p className="text-paper/80">Quick answers first. If you still need us, send a message and a real person replies, usually the same day.</p>
      </header>
      <FaqList title="Buying tickets" faqs={BUYER_FAQS} />
      <FaqList title="Selling tickets" faqs={ORGANISER_FAQS} />
      <section id="contact" className="card space-y-4 p-5">
        <h2 className="font-display text-3xl">Contact support</h2>
        <SupportForm />
      </section>
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/azantix/shell";
import { eventBy } from "@/lib/azantix/data";
import { zar } from "@/lib/azantix/money";
import { EMPTY_PASSES, sessionPerson, useAz } from "@/lib/azantix/store";

export const Route = createFileRoute("/tickets")({ component: TicketsPage });

function TicketsPage() {
  const person = useAz(sessionPerson);
  const passes = useAz((s) => s.passes ?? EMPTY_PASSES);
  const mine = passes.filter((pass) => pass.buyerId === person?.id);

  return (
    <Shell>
      <div className="space-y-4 px-4 py-5">
        <h1 className="font-display text-4xl">Your tickets</h1>
        <p className="text-sm text-muted">Show the code at the door. The gate marks it used.</p>
        {mine.length === 0 && <p className="text-sm text-muted">No tickets yet.</p>}
        {mine.map((pass) => {
          const event = eventBy(pass.eventSlug);
          return (
            <article key={pass.id} className="rounded-2xl border border-line bg-surface p-4">
              <h2 className="font-display text-2xl">{event?.title}</h2>
              <p className="text-sm text-muted">{event?.when}</p>
              <p className="mt-3 font-mono text-3xl tracking-[0.3em]">{pass.code}</p>
              <p className="mt-2 text-sm">
                {pass.status === "used" ? "Scanned" : "Valid"} · {zar(pass.paid)}
                {pass.fee > 0 ? ` including ${zar(pass.fee)} fee` : ""}
              </p>
              {event && (
                <Link to="/events/$slug" params={{ slug: event.slug }} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-gold">
                  Event
                </Link>
              )}
            </article>
          );
        })}
      </div>
    </Shell>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Shell } from "@/components/azantix/shell";
import { crew, eventBy, gigBy, roleLabel, venueBy } from "@/lib/azantix/data";
import { crewSplit, zar } from "@/lib/azantix/money";
import { EMPTY_ESCROWS, sessionPerson, useAz } from "@/lib/azantix/store";

export const Route = createFileRoute("/gigs/$gigId")({ component: GigDetail });

function GigDetail() {
  const { gigId } = Route.useParams();
  const gig = gigBy(gigId);
  const settings = useAz((s) => s.settings);
  const existing = useAz((s) => s.responses[gigId]);
  const respond = useAz((s) => s.respond);
  const accept = useAz((s) => s.acceptBid);
  const person = useAz(sessionPerson);
  const hold = useAz((s) => (s.escrows ?? EMPTY_ESCROWS).find((item) => item.gigId === gigId));
  const [showBid, setShowBid] = useState(false);
  const [amount, setAmount] = useState(gig ? String(gig.rate) : "");
  const [note, setNote] = useState("");

  if (!gig) {
    return (
      <Shell>
        <p className="px-4 py-8 text-muted">That call is not on the board.</p>
      </Shell>
    );
  }

  const event = eventBy(gig.eventSlug);
  const venue = event ? venueBy(event.venueSlug) : undefined;
  const split = crewSplit(gig.rate, settings.crewMarginPercent, settings.crewMarginPaidBy);
  const matched = crew.filter((person) => person.roles.includes(gig.role));

  return (
    <Shell>
      <article className="space-y-5 px-4 py-5">
        <p className="text-xs font-semibold tracking-widest text-gold uppercase">
          {roleLabel(gig.role)} · {gig.shift}
        </p>
        <h1 className="font-display text-4xl">{event?.title}</h1>
        <p className="text-sm text-muted">
          {event?.city} · {venue?.name} · {event?.when}
        </p>
        <p>{gig.note}</p>
        <p className="text-sm">
          {gig.filled}/{gig.headcount} booked · offered {zar(gig.rate)}
        </p>
        <div className="rounded-2xl border border-line bg-surface p-4 text-sm">
          <p className="font-semibold">Escrow</p>
          <p className="mt-1 text-muted">
            Organiser is charged {zar(split.organiser)}. Crew receives {zar(split.crew)}. Platform margin {zar(split.margin)} (
            {settings.crewMarginPercent}%, paid by {settings.crewMarginPaidBy}). Funds release {settings.escrowReleaseHours} hours after the event.
          </p>
          <Link to="/settings" className="mt-2 inline-block font-semibold text-gold">
            Platform rates
          </Link>
        </div>

        {hold && (
          <p className="text-sm font-semibold">
            Escrow {hold.status}: crew {zar(hold.crewPayout)}, organiser {zar(hold.organiserCharge)}.
          </p>
        )}
        {existing?.kind === "bid" && !hold && person && (person.superAdmin || person.activeRole === "organizer") && (
          <button type="button" className="min-h-11 rounded-full bg-gold px-5 text-sm font-semibold text-ink" onClick={() => accept(gig.id)}>
            Accept bid into escrow
          </button>
        )}
        {existing ? (
          <p className="rounded-2xl bg-raised p-4 text-sm">
            {existing.kind === "bid"
              ? `Bid sent at ${zar(existing.amount ?? gig.rate)}.`
              : `You accepted ${zar(gig.rate)}.`}
            {existing.note ? ` “${existing.note}”` : ""}
          </p>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              className="min-h-12 w-full rounded-full bg-gold text-sm font-semibold text-ink"
              onClick={() => {
                respond(gig.id, { kind: "interest", note: note.trim() });
                toast.success("Interest sent. Held in escrow until the shift.");
              }}
            >
              Accept {zar(gig.rate)}
            </button>
            <button type="button" className="min-h-11 text-sm font-semibold text-gold" onClick={() => setShowBid((v) => !v)}>
              {showBid ? "Hide bid" : "Make a different bid"}
            </button>
            {showBid && (
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const value = Number(amount);
                  if (!Number.isFinite(value) || value <= 0) {
                    toast.error("Enter a rate in rand");
                    return;
                  }
                  respond(gig.id, { kind: "bid", amount: value, note: note.trim() });
                  toast.success("Bid in");
                }}
              >
                <label className="block text-sm">
                  Your rate (ZAR)
                  <input
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    inputMode="decimal"
                    className="mt-1 min-h-11 w-full rounded-xl border border-line bg-raised px-3"
                  />
                </label>
                <label className="block text-sm">
                  Note
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={240}
                    className="mt-1 min-h-11 w-full rounded-xl border border-line bg-raised px-3"
                  />
                </label>
                <button type="submit" className="min-h-11 rounded-full border border-line px-5 text-sm font-semibold">
                  Submit bid
                </button>
              </form>
            )}
          </div>
        )}

        <section className="space-y-3">
          <h2 className="font-display text-2xl">Crew organisers can see</h2>
          {matched.slice(0, 2).map((person) => (
            <Link key={person.id} to="/profile" className="flex gap-3 rounded-2xl border border-line p-3">
              <img src={person.photo} alt="" className="size-14 rounded-full object-cover" />
              <div>
                <p className="font-semibold">{person.name}</p>
                <p className="text-sm text-muted">
                  {person.jobs} Azantix jobs · {person.rating.toFixed(1)} stars
                </p>
                <p className="text-sm">{person.recent[0]?.event}</p>
              </div>
            </Link>
          ))}
        </section>
      </article>
    </Shell>
  );
}

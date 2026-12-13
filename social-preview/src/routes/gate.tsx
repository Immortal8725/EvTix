import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell } from "@/components/azantix/shell";
import { eventBy } from "@/lib/azantix/data";
import { EMPTY_PASSES, hydrateAz, sessionPerson, useAz } from "@/lib/azantix/store";

export const Route = createFileRoute("/gate")({ component: GatePage });

function useHydrated() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    hydrateAz();
    if (useAz.persist?.hasHydrated()) setReady(true);
    return useAz.persist?.onFinishHydration(() => setReady(true));
  }, []);
  return ready;
}

function GatePage() {
  const ready = useHydrated();
  const person = useAz(sessionPerson);
  const passes = useAz((s) => s.passes ?? EMPTY_PASSES);
  const scan = useAz((s) => s.scanCode);
  const [code, setCode] = useState("");
  const [result, setResult] = useState("");
  const allowed = !!person && (person.superAdmin || person.roles.includes("scanner"));

  return (
    <Shell>
      <div className="space-y-4 px-4 py-5">
        <div>
          <p className="text-xs font-semibold tracking-widest text-gold uppercase">Door</p>
          <h1 className="font-display text-4xl">Gate</h1>
          <p className="mt-1 text-sm text-muted">Type the six-character code from the ticket. A used code will not pass again.</p>
        </div>
        {!allowed && <p className="text-sm text-muted">Switch to Gate, or ask a superadmin to grant it.</p>}
        {allowed && !ready && <p className="text-sm text-muted">Opening the door list…</p>}
        {allowed && ready && (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              const outcome = scan(code);
              setResult(
                outcome === "ok"
                  ? "Admitted."
                  : outcome === "used"
                    ? "Already scanned."
                    : outcome === "denied"
                      ? "This role cannot scan."
                      : "No ticket with that code.",
              );
            }}
          >
            <label className="block text-sm">
              Ticket code
              <input
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                autoCapitalize="characters"
                className="mt-1 min-h-12 w-full rounded-xl border border-line bg-raised px-3 font-mono text-lg tracking-widest"
              />
            </label>
            <button type="submit" className="min-h-12 w-full rounded-full bg-gold text-sm font-semibold text-ink">
              Admit
            </button>
            {result && <p className="text-sm font-semibold">{result}</p>}
          </form>
        )}
        <section className="space-y-2">
          <h2 className="font-display text-2xl">Recent tickets</h2>
          {passes.length === 0 && <p className="text-sm text-muted">No tickets sold on this device yet.</p>}
          {passes.map((pass) => {
            const event = eventBy(pass.eventSlug);
            return (
              <p key={pass.id} className="text-sm">
                <span className="font-mono">{pass.code}</span> · {event?.title} · {pass.buyerName} · {pass.status}
              </p>
            );
          })}
        </section>
      </div>
    </Shell>
  );
}

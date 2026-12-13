import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Shell } from "@/components/azantix/shell";
import { CITIES, ROLES, eventBy, gigs, roleLabel, type RoleId } from "@/lib/azantix/data";
import { zar } from "@/lib/azantix/money";
import { useAz } from "@/lib/azantix/store";

export const Route = createFileRoute("/gigs/")({ component: Gigs });

function Gigs() {
  const [role, setRole] = useState<RoleId | "all">("all");
  const [city, setCity] = useState("All");
  const responses = useAz((s) => s.responses);
  const list = useMemo(
    () =>
      gigs.filter((gig) => {
        const event = eventBy(gig.eventSlug);
        if (!event) return false;
        if (role !== "all" && gig.role !== role) return false;
        if (city !== "All" && event.city !== city) return false;
        return true;
      }),
    [role, city],
  );

  return (
    <Shell>
      <div className="space-y-4 px-4 py-5">
        <div>
          <p className="text-xs font-semibold tracking-widest text-gold uppercase">Work</p>
          <h1 className="font-display text-4xl">Gigs</h1>
          <p className="mt-1 text-sm text-muted">Open calls from organisers. Accept the offered rate, or bid your own.</p>
        </div>
        <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Role">
          <Filter on={role === "all"} onClick={() => setRole("all")} label="All" />
          {ROLES.map((item) => (
            <Filter key={item.id} on={role === item.id} onClick={() => setRole(item.id)} label={item.label} />
          ))}
        </div>
        <div className="flex gap-2 overflow-x-auto" role="group" aria-label="City">
          {["All", ...CITIES].map((name) => (
            <Filter key={name} on={city === name} onClick={() => setCity(name)} label={name} />
          ))}
        </div>
        <ul className="space-y-3">
          {list.map((gig) => {
            const event = eventBy(gig.eventSlug);
            if (!event) return null;
            const mine = responses[gig.id];
            return (
              <li key={gig.id}>
                <Link to="/gigs/$gigId" params={{ gigId: gig.id }} className="block rounded-2xl border border-line bg-surface p-4">
                  <p className="text-xs font-semibold tracking-wide text-gold uppercase">
                    {roleLabel(gig.role)} · {gig.shift}
                  </p>
                  <h2 className="font-display text-2xl">{event.title}</h2>
                  <p className="text-sm text-muted">
                    {event.city} · {event.when}
                  </p>
                  <p className="mt-2 text-sm">
                    {zar(gig.rate)} offered · {gig.filled}/{gig.headcount} booked
                    {mine ? ` · You ${mine.kind === "bid" ? "bid" : "accepted"}` : ""}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
        {list.length === 0 && <p className="text-sm text-muted">No open calls for that filter.</p>}
      </div>
    </Shell>
  );
}

function Filter({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${on ? "bg-gold text-ink" : "border border-line"}`}
    >
      {label}
    </button>
  );
}

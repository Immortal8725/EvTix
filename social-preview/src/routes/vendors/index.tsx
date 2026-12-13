import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/azantix/shell";
import { stalls } from "@/lib/azantix/data";
import { zar } from "@/lib/azantix/money";
import { sessionPerson, useAz } from "@/lib/azantix/store";

export const Route = createFileRoute("/vendors/")({ component: VendorsPage });

function VendorsPage() {
  const person = useAz(sessionPerson);
  const own = useAz((s) => s.ownStall);
  const save = useAz((s) => s.saveStall);
  const vendor = !!person && (person.roles.includes("vendor") || person.superAdmin);
  const [name, setName] = useState(own?.name ?? "");
  const [city, setCity] = useState(own?.city ?? "");
  const [offer, setOffer] = useState(own?.offer ?? "");
  const [rate, setRate] = useState(own ? String(own.rate) : "");

  return (
    <Shell>
      <div className="space-y-5 px-4 py-5">
        <div>
          <p className="text-xs font-semibold tracking-widest text-gold uppercase">Stalls</p>
          <h1 className="font-display text-4xl">Vendors</h1>
          <p className="mt-1 text-sm text-muted">Organisers book a stall onto an event. Vendors list what they bring.</p>
        </div>
        <ul className="space-y-3">
          {stalls.map((stall) => (
            <li key={stall.slug}>
              <Link to="/vendors/$slug" params={{ slug: stall.slug }} className="flex gap-3 rounded-2xl border border-line p-3">
                <img src={stall.photo} alt="" className="size-16 rounded-xl object-cover" />
                <div>
                  <p className="font-semibold">{stall.name}</p>
                  <p className="text-sm text-muted">
                    {stall.kind} · {stall.city} · {zar(stall.rate)}
                  </p>
                </div>
              </Link>
            </li>
          ))}
          {own && (
            <li className="rounded-2xl border border-line p-3 text-sm">
              <p className="font-semibold">{own.name}</p>
              <p className="text-muted">
                {own.city} · {zar(own.rate)} · listed by you
              </p>
              <p className="mt-1">{own.offer}</p>
            </li>
          )}
        </ul>
        {vendor && (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              const amount = Number(rate);
              if (!name.trim() || !Number.isFinite(amount)) return;
              save({ name: name.trim(), city: city.trim() || "Johannesburg", offer: offer.trim(), rate: amount });
            }}
          >
            <h2 className="font-display text-2xl">Your stall</h2>
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Stall name" required className="min-h-11 w-full rounded-xl border border-line bg-raised px-3" />
            <input value={city} onChange={(event) => setCity(event.target.value)} placeholder="City" className="min-h-11 w-full rounded-xl border border-line bg-raised px-3" />
            <input value={offer} onChange={(event) => setOffer(event.target.value)} placeholder="What you sell" className="min-h-11 w-full rounded-xl border border-line bg-raised px-3" />
            <input value={rate} onChange={(event) => setRate(event.target.value)} inputMode="decimal" placeholder="Day rate (ZAR)" className="min-h-11 w-full rounded-xl border border-line bg-raised px-3" />
            <button type="submit" className="min-h-11 rounded-full bg-gold px-5 text-sm font-semibold text-ink">
              Save stall
            </button>
          </form>
        )}
      </div>
    </Shell>
  );
}

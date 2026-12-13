import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Shell } from "@/components/azantix/shell";
import { artists, events, venues } from "@/lib/azantix/data";
import { sessionPerson, useAz } from "@/lib/azantix/store";

export const Route = createFileRoute("/explore")({ component: Explore });

type Row =
  | { kind: "Event"; slug: string; title: string; meta: string; image: string }
  | { kind: "Artist"; slug: string; title: string; meta: string; image: string }
  | { kind: "Venue"; slug: string; title: string; meta: string; image: string };

function Card({ row }: { row: Row }) {
  const body = (
    <>
      <img src={row.image} alt="" className="size-16 rounded-xl object-cover" />
      <div className="min-w-0">
        <p className="text-xs font-semibold tracking-wide text-gold uppercase">{row.kind}</p>
        <p className="truncate font-semibold">{row.title}</p>
        <p className="truncate text-sm text-muted">{row.meta}</p>
      </div>
    </>
  );
  const className = "flex items-center gap-3 rounded-2xl border border-line bg-surface p-3";
  if (row.kind === "Event") {
    return (
      <Link to="/events/$slug" params={{ slug: row.slug }} className={className}>
        {body}
      </Link>
    );
  }
  if (row.kind === "Artist") {
    return (
      <Link to="/artists/$slug" params={{ slug: row.slug }} className={className}>
        {body}
      </Link>
    );
  }
  return (
    <Link to="/venues/$slug" params={{ slug: row.slug }} className={className}>
      {body}
    </Link>
  );
}

function Explore() {
  const [q, setQ] = useState("");
  const person = useAz(sessionPerson);
  const planner = !!person && (person.superAdmin || person.roles.includes("organizer"));
  const query = q.trim().toLowerCase();
  const list = useMemo(() => {
    const rows: Row[] = [
      ...events.map((e) => ({ kind: "Event" as const, slug: e.slug, title: e.title, meta: `${e.city} · ${e.when}`, image: e.image })),
      ...artists.map((a) => ({ kind: "Artist" as const, slug: a.slug, title: a.name, meta: a.city, image: a.photo })),
      ...venues.map((v) => ({ kind: "Venue" as const, slug: v.slug, title: v.name, meta: v.city, image: v.photo })),
    ];
    if (!query) return rows;
    return rows.filter((r) => `${r.title} ${r.meta} ${r.kind}`.toLowerCase().includes(query));
  }, [query]);

  return (
    <Shell>
      <div className="space-y-4 px-4 py-5">
        <div>
          <p className="text-xs font-semibold tracking-widest text-gold uppercase">Discover</p>
          <h1 className="font-display text-4xl">Explore</h1>
        </div>
        {planner && (
          <Link to="/plan" className="block rounded-2xl border border-line bg-surface p-4">
            <p className="text-xs font-semibold tracking-widest text-gold uppercase">Organiser</p>
            <p className="mt-1 font-semibold">Where to play</p>
            <p className="text-sm text-muted">Venues and anonymous buyer dots. No names, no streets, no IPs.</p>
          </Link>
        )}
        <label className="block">
          <span className="sr-only">Search events, artists, and venues</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search events, artists, venues"
            className="min-h-11 w-full rounded-full border border-line bg-raised px-4 text-sm"
          />
        </label>
        <ul className="space-y-3">
          {list.map((row) => (
            <li key={`${row.kind}-${row.slug}`}>
              <Card row={row} />
            </li>
          ))}
        </ul>
        {list.length === 0 && <p className="text-sm text-muted">Nothing matches that search.</p>}
      </div>
    </Shell>
  );
}

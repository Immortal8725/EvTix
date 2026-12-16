import Link from "next/link";
import { crewLabel, CREW_ROLES } from "@/lib/crew";
import { fetchCrew, fetchCrewNeeds } from "@/lib/server";
import { zar } from "@/lib/api";

export const dynamic = "force-dynamic";

const KNOWN = new Set(CREW_ROLES.map((role) => role.id));

export default async function CrewPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const { role } = await searchParams;
  const filter = role && KNOWN.has(role as (typeof CREW_ROLES)[number]["id"]) ? role : "";
  const [people, needs] = await Promise.all([fetchCrew(filter), fetchCrewNeeds(filter)]);

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-gold">Azantix roster</p>
          <h1 className="text-2xl font-semibold">Gigs</h1>
          <details className="mt-2 max-w-2xl text-sm text-paper/70"><summary className="min-h-8 cursor-pointer font-semibold text-gold">How crew gigs work</summary><p className="mt-1">
            Register as a person on the platform roster. When an organiser has a show, they hire you through Azantix or post a call.
            You bid, or show interest, for a role and a shift.
          </p></details>
        </div>
        <div className="flex gap-2">
          <Link href="/jobs/profile" className="rounded-full border border-[var(--line)] px-5 py-2.5 text-sm font-semibold">
            My crew profile
          </Link>
          <Link href="/jobs/register" className="rounded-full bg-gold px-5 py-2.5 text-sm font-semibold text-ink">
            Join the roster
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href="/jobs" className={`rounded-full px-3 py-1 text-sm ${filter ? "border border-[var(--line)]" : "bg-gold text-ink"}`}>
          All
        </Link>
        {CREW_ROLES.map((item) => (
          <Link
            key={item.id}
            href={`/jobs?role=${item.id}`}
            className={`rounded-full px-3 py-1 text-sm ${filter === item.id ? "bg-gold text-ink" : "border border-[var(--line)]"}`}
          >
            {item.label}
          </Link>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Open calls</h2>
        {needs.map((need) => (
          <Link key={need.id} href={`/jobs/needs/${need.id}`} className="card block p-5 hover:border-gold/40">
            <p className="text-xs uppercase text-gold">
              {crewLabel(need.role)} · {crewLabel(need.shift)}
            </p>
            <h3 className="text-base font-semibold">{need.eventTitle}</h3>
            <p className="mt-1 text-sm text-paper/70">{need.city}{need.note ? ` · ${need.note}` : ""}</p>
            <p className="mt-3 text-sm">
              {zar(need.rate)} offered · {need.filled}/{need.headcount} booked · {need.responseCount} response(s)
            </p>
          </Link>
        ))}
        {!needs.length && <p className="text-paper/70">No open calls for this role. Organisers post them from the desk.</p>}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">People on the roster</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {people.map((person) => (
            <article key={person.id} className="card p-5">
              <p className="text-xs uppercase text-gold">{person.roster}</p>
              <h3 className="text-base font-semibold">{person.name}</h3>
              <p className="text-sm text-paper/70">
                {person.city}
                {person.dayRate != null ? ` · ${zar(person.dayRate)} / day` : ""}
              </p>
              <p className="mt-2 text-sm">{person.roles.map((roleId) => crewLabel(roleId)).join(" · ")}</p>
              {person.bio && <p className="mt-2 text-sm text-paper/70">{person.bio}</p>}
            </article>
          ))}
        </div>
        {!people.length && <p className="text-paper/70">No one on the roster for this role yet.</p>}
      </section>
    </div>
  );
}

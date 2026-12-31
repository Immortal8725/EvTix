import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { BriefcaseBusiness, Brush, Camera, Clapperboard, Disc3, DoorOpen, Footprints, Grid3x3, LayoutGrid, Lightbulb, Mic, Shield, Sparkles, Speaker, Stethoscope, UsersRound, Video, Wine, Wrench, type LucideIcon } from "lucide-react";
import { Banner } from "@/components/banner";
import { crewLabel, CREW_ROLES } from "@/lib/crew";
import { fetchCrew, fetchCrewNeeds, fetchEvent } from "@/lib/server";
import { zar } from "@/lib/api";

export const dynamic = "force-dynamic";

const KNOWN = new Set<string>(CREW_ROLES.map((role) => role.id));
const ROLE_ICON: Record<string, LucideIcon> = {
  sound: Speaker, security: Shield, bar: Wine, lighting: Lightbulb, doors: DoorOpen, photographer: Camera, videographer: Video,
  camera: Clapperboard, dj: Disc3, mc: Mic, usher: UsersRound, decor: Sparkles, makeup: Brush, medic: Stethoscope, stage: Wrench, runner: Footprints,
};

/** Gigs as a social screen: a profile-style header, role chips like stories, open calls as a poster grid, the roster as people cards. */
export default async function CrewPage({ searchParams }: { searchParams: Promise<{ role?: string; tab?: string }> }) {
  const { role, tab } = await searchParams;
  const filter = role && KNOWN.has(role) ? role : "";
  const roster = tab === "roster";
  const [people, needs] = await Promise.all([fetchCrew(filter), fetchCrewNeeds(filter)]);
  // Each call shows its event's own poster; a call without one falls back to the title placeholder.
  const ids = [...new Set(needs.map((n) => n.eventId))].slice(0, 24);
  const events = await Promise.all(ids.map((id) => fetchEvent(id).catch(() => null)));
  const posters = new Map(ids.map((id, i) => [id, events[i]?.bannerImageUrl]));
  const link = (next: { role?: string; tab?: string }) => {
    const q = new URLSearchParams();
    if (next.role) q.set("role", next.role);
    if (next.tab === "roster") q.set("tab", "roster");
    const s = q.toString();
    return s ? "/jobs?" + s : "/jobs";
  };

  return (
    <div className="-mx-4 -mt-6 w-auto max-w-3xl md:mx-auto">
      <header className="px-4 pb-3 pt-2">
        <div className="flex items-center gap-6">
          <span className="flex size-20 shrink-0 items-center justify-center rounded-full bg-gold p-0.5" aria-hidden="true">
            <span className="flex size-full items-center justify-center rounded-full border-2 border-[var(--bg)] bg-input text-paper">
              <BriefcaseBusiness className="size-8" />
            </span>
          </span>
          <div className="flex flex-1 justify-around text-center">
            <p className="text-sm"><span className="block text-lg font-semibold text-paper">{needs.length}</span><span className="text-muted">open {needs.length === 1 ? "call" : "calls"}</span></p>
            <p className="text-sm"><span className="block text-lg font-semibold text-paper">{people.length}</span><span className="text-muted">on roster</span></p>
          </div>
        </div>
        <h1 className="mt-3 text-base font-semibold text-paper">Event Crew (Gigs)</h1>
        <p className="text-sm text-paper">Work paid shifts at Azantix events. Crew calls from Azantix organisers: show interest for a role and a shift.</p>
        <ServicesBridge className="mt-2" />
        <details className="text-sm text-muted">
          <summary className="inline-flex min-h-8 cursor-pointer items-center font-semibold text-gold">How crew gigs work</summary>
          <p className="pb-1">Register on the roster. When an organiser has a show, they hire you through Azantix or post a call. You bid, or show interest, for a role and a shift.</p>
        </details>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Link href="/jobs/profile" className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[var(--surface)] text-sm font-semibold text-paper hover:opacity-90">My crew profile</Link>
          <Link href="/jobs/register" className="inline-flex min-h-10 items-center justify-center rounded-lg bg-action text-sm font-semibold text-action-fg hover:bg-action-2">Join the roster</Link>
        </div>
      </header>

      <nav aria-label="Crew roles" className="flex gap-3 overflow-x-auto px-4 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <RoleBubble href={link({ tab })} label="All" icon={LayoutGrid} active={!filter} />
        {CREW_ROLES.map((item) => (
          <RoleBubble key={item.id} href={link({ role: item.id, tab })} label={item.label} icon={ROLE_ICON[item.id] ?? BriefcaseBusiness} active={filter === item.id} />
        ))}
      </nav>

      <div className="grid grid-cols-2 border-b border-line" role="tablist" aria-label="Event Crew (Gigs) views">
        <Link href={link({ role: filter })} role="tab" aria-selected={!roster} className={"inline-flex min-h-11 items-center justify-center gap-2 text-sm font-semibold " + (roster ? "border-b-2 border-transparent text-muted" : "border-b-2 border-paper text-paper")}>
          <Grid3x3 className="size-4" aria-hidden="true" /> Open calls
        </Link>
        <Link href={link({ role: filter, tab: "roster" })} role="tab" aria-selected={roster} className={"inline-flex min-h-11 items-center justify-center gap-2 text-sm font-semibold " + (roster ? "border-b-2 border-paper text-paper" : "border-b-2 border-transparent text-muted")}>
          <UsersRound className="size-4" aria-hidden="true" /> Roster
        </Link>
      </div>

      {!roster && (
        <section aria-label="Open calls">
          {needs.length ? (
            <div className="grid grid-cols-2 gap-0.5 md:grid-cols-3">
              <InfiniteList loop resetKey={String(role || "")}>
                {needs.map((need) => (
                <Link key={need.id} href={"/jobs/needs/" + need.id} className="group relative block aspect-[4/5] overflow-hidden bg-input" aria-label={crewLabel(need.role) + " for " + need.eventTitle}>
                  <Banner src={posters.get(need.eventId)} title={need.eventTitle} className="h-full transition-transform group-hover:scale-[1.02]" size="thumb" />
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-semibold text-white">{crewLabel(need.role)} · {crewLabel(need.shift)}</span>
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-2 pb-2 pt-10 text-white">
                    <span className="line-clamp-2 text-xs font-semibold leading-tight">{need.eventTitle}</span>
                    <span className="mt-0.5 block text-sm font-semibold">{zar(need.rate)}</span>
                    <span className="block truncate text-[11px] text-white/80">{need.filled}/{need.headcount} booked · {need.responseCount} {need.responseCount === 1 ? "response" : "responses"}</span>
                  </span>
                </Link>
              ))}
              </InfiniteList>
            </div>
          ) : (
            <Empty text="No open calls for this role yet. Organisers post them from the desk." />
          )}
        </section>
      )}

      {roster && (
        <section aria-label="People on the roster" className="px-4 pt-3">
          {people.length ? (
            <ul className="grid gap-2 sm:grid-cols-2">
              <InfiniteList as="li" loop resetKey={String(role || "")}>
                {people.map((person) => (
                <li key={person.id} className="flex gap-3 rounded-2xl border border-line bg-card p-3">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-gold p-0.5" aria-hidden="true">
                    <span className="flex size-full items-center justify-center rounded-full border-2 border-[var(--bg)] bg-input font-semibold text-paper">{person.name.trim().charAt(0).toUpperCase()}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-paper">{person.name}</p>
                    <p className="truncate text-xs text-muted">{person.roles.map((id) => crewLabel(id)).join(" · ")} · {person.city}</p>
                    {person.bio && <p className="mt-1 line-clamp-2 text-sm text-paper">{person.bio}</p>}
                    <p className="mt-1 text-xs text-muted">{person.roster}{person.dayRate != null ? " · " + zar(person.dayRate) + " / day" : ""}</p>
                  </div>
                </li>
              ))}
              </InfiniteList>
            </ul>
          ) : (
            <Empty text="No one on the roster for this role yet." />
          )}
        </section>
      )}

      <footer className="px-4 pb-6 pt-5">
        <ServicesBridge />
      </footer>
    </div>
  );
}

/** Cross-link to the public Services storefront, so crew shifts are never confused with advertising your own services. */
function ServicesBridge({ className = "" }: { className?: string }) {
  return (
    <p className={"rounded-xl border border-line bg-card px-3 py-2 text-xs text-muted " + className}>
      Want to advertise your own services to everyday customers?{" "}
      <Link href="/services/manage" className="font-semibold text-gold hover:underline">Set up My Services →</Link>
    </p>
  );
}

function RoleBubble({ href, label, icon: Icon, active }: { href: string; label: string; icon: LucideIcon; active: boolean }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className="flex w-20 shrink-0 flex-col items-center gap-1 text-center">
      <span className={"flex size-14 items-center justify-center rounded-full p-0.5 " + (active ? "bg-gold" : "bg-line")}>
        <span className="flex size-full items-center justify-center rounded-full border-2 border-[var(--bg)] bg-input text-paper"><Icon className="size-5" aria-hidden="true" /></span>
      </span>
      <span className={"w-full truncate text-[11px] " + (active ? "font-semibold text-paper" : "text-muted")}>{label}</span>
    </Link>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="px-6 py-10 text-center text-sm text-muted">{text}</p>;
}

"use client";

import { Banner } from "@/components/banner";
import { PayoutsSettlementInfo } from "@/components/payouts-settlement-info";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar } from "@/lib/api";
import { Badge, Button } from "@/components/ui";
import { ActionGrid, ActionLink } from "@/components/action-link";
import {
  Banknote, CalendarClock, ClipboardList, HandCoins, Heart, MapPin, Pencil,
  Plus, Printer, Rocket, Sparkles, ScanLine, Store, Tag, UserPlus, Users,
  Code,
  Armchair,
  LayoutGrid,
} from "lucide-react";

type Dash = {
  organizer?: { businessName: string; status: string };
  totalSold: number;
  pendingPayout: number;
  paidOut: number;
  events: { id: string; title: string; status: string; sold: number; capacity: number; city: string; startDateTime: string; bannerImageUrl?: string }[];
  payouts: { id: string; amount: number; status: string; scheduledFor: string }[];
};

export default function OrganizerHome() {
  const [dash, setDash] = useState<Dash | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!getToken()) {
      setErr("login");
      return;
    }
    api<Dash>("/api/v1/organizer/dashboard")
      .then(setDash)
      .catch((e) => setErr(e.message));
  }, []);

  if (err === "login") {
    return (
      <div className="mx-auto max-w-sm py-10 text-center">
        <p className="font-semibold text-paper">Sign in to open your organiser dashboard</p>
        <Link href={"/login?next=" + encodeURIComponent("/organizer")} className="mt-4 inline-flex min-h-10 items-center justify-center rounded-lg bg-action px-6 text-sm font-semibold text-action-fg">Sign in</Link>
      </div>
    );
  }
  if (err && !dash) {
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-line bg-card p-6">
        <h1 className="font-display text-3xl">Become an organiser</h1>
        <p className="text-paper/70">{err}</p>
        <div className="flex gap-2">
          <Link href="/organizer/apply">
            <Button>Apply</Button>
          </Link>
          <Link href="/applications">
            <Button variant="ghost">Check my application</Button>
          </Link>
        </div>
      </div>
    );
  }
  if (!dash) return <p className="py-10 text-center text-sm text-muted">Loading dashboard…</p>;

  return (
    <div className="-mx-4 -mt-6 w-auto max-w-4xl md:mx-auto">
      {/* Azantix identity: the organiser dashboard as a profile. Name and counts up top, tools as a story-style row, events as posts. */}
      <header className="px-4 pb-3 pt-3">
        <div className="flex items-center gap-5">
          <span className="flex size-20 shrink-0 items-center justify-center rounded-full bg-gold p-0.5" aria-hidden="true">
            <span className="flex size-full items-center justify-center rounded-full border-2 border-[var(--bg)] bg-input font-display text-3xl text-paper">{(dash.organizer?.businessName || "O").trim().charAt(0).toUpperCase()}</span>
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-base font-semibold text-paper">{dash.organizer?.businessName || "Organiser"}</h1>
              {dash.organizer?.status && <Badge>{dash.organizer.status}</Badge>}
            </div>
            <div className="mt-2 flex justify-between gap-3 text-left sm:justify-start sm:gap-8">
              <p className="text-sm"><span className="block text-lg font-semibold text-paper">{dash.events.length}</span><span className="text-muted">{dash.events.length === 1 ? "event" : "events"}</span></p>
              <p className="text-sm"><span className="block text-lg font-semibold text-paper">{dash.totalSold}</span><span className="text-muted">tickets sold</span></p>
              <p className="text-sm"><span className="block text-lg font-semibold text-paper">{zar(dash.paidOut)}</span><span className="text-muted">paid out</span></p>
            </div>
          </div>
        </div>
        <p className="mt-3 text-sm text-paper">Sales, scans, payouts</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Link href="/organizer/events/new" className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-action text-sm font-semibold text-action-fg hover:bg-action-2"><Plus size={16} aria-hidden="true" />Create event</Link>
          <Link href="/organizer/plan" className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-[var(--surface)] text-sm font-semibold text-paper hover:opacity-90"><MapPin size={16} aria-hidden="true" />Where to play</Link>
        </div>
      </header>

      <section aria-label="Organiser tools" className="px-4 pb-1">
      <ActionGrid>
        <ActionLink href="/organizer/launch-kit" icon={<Rocket size={18} />}>Launch kit</ActionLink>
        <ActionLink href="/organizer/assistant" icon={<Sparkles size={18} />}>Assistant</ActionLink>
        <ActionLink href="/organizer/payouts" icon={<Banknote size={18} />}>Payouts</ActionLink>
        <ActionLink href="/organizer/promos" icon={<Tag size={18} />}>Promo codes</ActionLink>
        <ActionLink href="/organizer/followers" icon={<Heart size={18} />}>Followers</ActionLink>
        <ActionLink href="/organizer/campaigns" icon={<Users size={18} />}>Campaigns</ActionLink>
        <ActionLink href="/organizer/crew" icon={<Users size={18} />}>Hire crew</ActionLink>
        <ActionLink href="/organizer/jobs" icon={<ClipboardList size={18} />}>Vendor briefs</ActionLink>
        <ActionLink href="/organizer/developers" icon={<Code size={18} />}>Website, embed and API</ActionLink>
        <button
          type="button"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-input px-4 py-2 text-sm font-semibold text-paper transition hover:border-gold"
          onClick={async () => {
            try {
              await api("/api/v1/organizer/advance", { method: "POST" });
              toast.success("R15k venue-deposit advance paid");
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}
        >
          <HandCoins size={18} aria-hidden="true" />
          Ticket factoring
        </button>
      </ActionGrid>
      </section>

      <div className="mx-4 mt-3 grid grid-cols-3 divide-x divide-line rounded-2xl border border-line bg-card">
        <div className="px-3 py-3">
          <p className="text-xs text-muted">Tickets sold</p>
          <p className="text-lg font-semibold text-paper">{dash.totalSold}</p>
        </div>
        <div className="px-3 py-3">
          <p className="text-xs text-muted">Pending 24h payout</p>
          <p className="text-lg font-semibold text-paper">{zar(dash.pendingPayout)}</p>
        </div>
        <div className="px-3 py-3">
          <p className="text-xs text-muted">Already paid out</p>
          <p className="text-lg font-semibold text-paper">{zar(dash.paidOut)}</p>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2 border-y border-line px-4 py-2.5 text-sm font-semibold text-paper">
        <LayoutGrid className="size-4" aria-hidden="true" /> Your events
      </div>
      {dash.events.length === 0 && (
        <div className="px-6 py-10 text-center">
          <p className="font-semibold text-paper">No events yet</p>
          <p className="mt-1 text-sm text-muted">Create your first event and it shows up here.</p>
        </div>
      )}
      <div className="divide-y divide-line">
        {dash.events.map((e) => (
          <div key={e.id} className="space-y-3 px-4 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="block h-14 w-14 shrink-0 overflow-hidden rounded-lg">
                  <Banner src={e.bannerImageUrl} title={e.title} className="h-14" size="thumb" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-paper">{e.title}</p>
                  <p className="text-sm text-paper/70">
                    {e.city} · {e.sold}/{e.capacity} sold
                  </p>
                </div>
              </div>
              <Badge>{e.status}</Badge>
            </div>
            <ActionGrid>
              <ActionLink href={`/organizer/events/${e.id}/live`} primary icon={<ScanLine size={18} />}>
                Live gate (add scanners)
              </ActionLink>
              <ActionLink href={`/organizer/events/${e.id}/edit`} primary icon={<Pencil size={18} />}>
                Edit
              </ActionLink>
              <ActionLink href={`/organizer/events/${e.id}/forecast`} icon={<ClipboardList size={18} />}>
                Sell-out forecast and alerts
              </ActionLink>
              <ActionLink href={`/organizer/events/${e.id}/live#add-scanner`} icon={<UserPlus size={18} />}>
                Add door staff
              </ActionLink>
              <ActionLink href={`/organizer/events/${e.id}/edit#place`} icon={<MapPin size={18} />}>
                Pin the place
              </ActionLink>
              <ActionLink href={`/organizer/events/${e.id}/house`} icon={<Store size={18} />}>
                Shop, queue, seats
              </ActionLink>
              <ActionLink href={`/organizer/events/${e.id}/box-office`} icon={<Printer size={18} />}>
                Box office and printing
              </ActionLink>
              <ActionLink href={`/organizer/events/${e.id}/reports`} icon={<ClipboardList size={18} />}>
                Reports and Featured
              </ActionLink>
              <ActionLink href={`/organizer/events/${e.id}/extras`} icon={<ClipboardList size={18} />}>
                Pricing, cover and cashless
              </ActionLink>
              <ActionLink href={`/organizer/events/${e.id}/transport`} icon={<ClipboardList size={18} />}>
                Transport and shuttles
              </ActionLink>
              <ActionLink href={`/organizer/crew?event=${e.id}`} icon={<Users size={18} />}>
                Crew
              </ActionLink>
              <ActionLink href={`/organizer/events/${e.id}/change`} icon={<CalendarClock size={18} />}>
                Move or cancel
              </ActionLink>
            </ActionGrid>
          </div>
        ))}
      </div>
      <div className="px-4 pt-4">
        <PayoutsSettlementInfo audience="organiser" />
      </div>
    </div>
  );
}

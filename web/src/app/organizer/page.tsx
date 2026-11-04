"use client";

import { Banner } from "@/components/banner";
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
    return <Link href="/login" className="text-gold">Sign in</Link>;
  }
  if (err && !dash) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-4xl">Become an organiser</h1>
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
  if (!dash) return <p>Loading dashboard…</p>;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-gold">{dash.organizer?.businessName}</p>
          <h1 className="font-display text-5xl">Sales, scans, payouts</h1>
        </div>
      </div>
      <ActionGrid>
        <ActionLink href="/organizer/events/new" primary icon={<Plus size={18} />}>Create event</ActionLink>
        <ActionLink href="/organizer/launch-kit" icon={<Rocket size={18} />}>Launch kit</ActionLink>
        <ActionLink href="/organizer/assistant" icon={<Sparkles size={18} />}>Assistant</ActionLink>
        <ActionLink href="/organizer/payouts" icon={<Banknote size={18} />}>Payouts</ActionLink>
        <ActionLink href="/organizer/promos" icon={<Tag size={18} />}>Promo codes</ActionLink>
        <ActionLink href="/organizer/followers" icon={<Heart size={18} />}>Followers</ActionLink>
        <ActionLink href="/organizer/campaigns" icon={<Users size={18} />}>Campaigns</ActionLink>
        <ActionLink href="/organizer/crew" icon={<Users size={18} />}>Hire crew</ActionLink>
        <ActionLink href="/organizer/jobs" icon={<ClipboardList size={18} />}>Vendor briefs</ActionLink>
        <ActionLink href="/organizer/developers" icon={<Code size={18} />}>Website, embed and API</ActionLink>
        <ActionLink href="/organizer/venues" icon={<Armchair size={18} />}>Saved venues</ActionLink>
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
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card p-5">
          <p className="text-xs uppercase text-paper/70">Tickets sold</p>
          <p className="font-display text-4xl">{dash.totalSold}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs uppercase text-paper/70">Pending 24h payout</p>
          <p className="font-display text-4xl">{zar(dash.pendingPayout)}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs uppercase text-paper/70">Already paid out</p>
          <p className="font-display text-4xl">{zar(dash.paidOut)}</p>
        </div>
      </div>
      <div className="space-y-3">
        {dash.events.map((e) => (
          <div key={e.id} className="card space-y-4 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="block h-14 w-14 shrink-0 overflow-hidden rounded-xl">
                  <Banner src={e.bannerImageUrl} title={e.title} className="h-14" size="thumb" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-display text-2xl">{e.title}</p>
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
    </div>
  );
}

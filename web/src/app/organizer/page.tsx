"use client";

import { Banner } from "@/components/banner";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar } from "@/lib/api";
import { Badge, Button } from "@/components/ui";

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
        <Link href="/organizer/events/new">
          <Button>Create event</Button>
        </Link>
        <Link href="/organizer/launch-kit">
          <Button variant="ghost">Launch kit</Button>
        </Link>
        <Link href="/organizer/payouts">
          <Button variant="ghost">Payouts</Button>
        </Link>
        <Link href="/organizer/promos">
          <Button variant="ghost">Promo codes</Button>
        </Link>
        <Link href="/organizer/followers">
          <Button variant="ghost">Followers</Button>
        </Link>
        <Link href="/organizer/crew">
          <Button variant="ghost">Hire crew</Button>
        </Link>
        <Link href="/organizer/jobs">
          <Button variant="ghost">Vendor briefs</Button>
        </Link>
        <Button
          variant="ghost"
          onClick={async () => {
            try {
              await api("/api/v1/organizer/advance", { method: "POST" });
              toast.success("R15k venue-deposit advance paid");
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}
        >
          Ticket factoring
        </Button>
      </div>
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
          <div key={e.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <span className="block h-14 w-14 shrink-0 overflow-hidden rounded-xl">
                <Banner src={e.bannerImageUrl} title={e.title} className="h-14" size="thumb" />
              </span>
              <div>
              <p className="font-display text-2xl">{e.title}</p>
              <p className="text-sm text-paper/70">
                {e.city} · {e.sold}/{e.capacity} sold
              </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Badge>{e.status}</Badge>
              <Link href={`/organizer/events/${e.id}/edit`} className="text-sm text-gold">
                Pin the place
              </Link>
              <Link href={`/organizer/events/${e.id}/house`} className="text-sm text-gold">
                Shop, queue, seats
              </Link>
              <Link href={`/organizer/events/${e.id}/box-office`} className="text-sm text-gold">
                Box office and printing
              </Link>
              <Link href={`/organizer/crew?event=${e.id}`} className="text-sm text-gold">
                Crew
              </Link>
              <Link href={`/organizer/events/${e.id}/live`} className="text-sm text-gold">
                Live gate
              </Link>
              <Link href={`/organizer/events/${e.id}/change`} className="text-sm text-gold">
                Move or cancel
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

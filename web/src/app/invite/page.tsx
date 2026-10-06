"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { api, getToken, safeNext, zar } from "@/lib/api";
import { whatsAppHref } from "@/lib/share";
import { Button } from "@/components/ui";

type Invite = {
  code: string;
  credit: number;
  referrals: { id: string; amount: number; status: string }[];
};

type EventRow = { slug: string; title: string };

export default function InvitePage() {
  const [invite, setInvite] = useState<Invite | null>(null);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [slug, setSlug] = useState("");
  const [needLogin, setNeedLogin] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      setNeedLogin(true);
      return;
    }
    api<Invite>("/api/v1/invite").then(setInvite).catch((e) => toast.error(e.message));
    api<{ events: EventRow[] }>("/api/v1/events").then((d) => {
      setEvents(d.events || []);
      if (d.events?.[0]) setSlug(d.events[0].slug);
    }).catch(() => {});
  }, []);

  if (needLogin) {
    return (
      <p>
        <Link href={`/login?next=${encodeURIComponent(safeNext("/invite"))}`} className="text-gold">Sign in</Link> to get your referral code.
      </p>
    );
  }
  if (!invite) return <p>Loading invite…</p>;

  const url = typeof window !== "undefined" && slug
    ? `${window.location.origin}/events/${slug}?ref=${invite.code}`
    : "";
  const text = slug ? `Come with me. ${url}` : invite.code;

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Bring a friend</p>
        <h1 className="font-display text-5xl">R20 when they buy</h1>
        <p className="mt-2 text-champagne">
          The link opens that event, with your code attached. You see how many friends paid, not their names.
        </p>
      </div>
      <div className="card space-y-4 p-6 text-center">
        <p className="text-xs uppercase text-champagne">Your code</p>
        <p className="font-display text-5xl text-gold">{invite.code}</p>
        <p className="text-sm text-champagne">Wallet balance {zar(invite.credit)}</p>
        <label className="block text-left text-sm">
          Event
          <select className="mt-1 w-full rounded-xl border border-[rgba(212,175,55,0.4)] bg-black/30 px-3 py-2" value={slug} onChange={(e) => setSlug(e.target.value)}>
            {events.map((event) => (
              <option key={event.slug} value={event.slug}>{event.title}</option>
            ))}
          </select>
        </label>
        <a className="inline-flex rounded-full bg-[#25D366] px-5 py-2.5 text-sm font-semibold text-ink" href={whatsAppHref(text)}>
          Send on WhatsApp
        </a>
        <Button
          variant="ghost"
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            toast.success("Event link copied");
          }}
        >
          Copy event link
        </Button>
      </div>
      <div className="card p-5">
        <h2 className="font-display text-2xl">Friends who paid</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {invite.referrals.map((r, index) => (
            <li key={r.id} className="flex justify-between border-b border-[var(--line)] py-2">
              <span>Friend {index + 1}</span>
              <span className="text-gold">{zar(r.amount)} · {r.status}</span>
            </li>
          ))}
          {!invite.referrals.length && <p className="text-champagne">Nobody has used your code yet.</p>}
        </ul>
      </div>
    </div>
  );
}

"use client";

import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, getToken, SESSION_EVENT } from "@/lib/api";
import { shortDate } from "@/lib/campus-portal";
import { HUB_TABS, Hub, HubEvent, SOCIETY_KINDS, priceLabel } from "@/lib/smart-campus";
import { Badge } from "@/components/ui";

/** Verified campus hub. The API checks the active account and exact requested institution. */
export default function CampusHub() {
  const { campus } = useParams<{ campus: string }>();
  const [d, setD] = useState<Hub | null>(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<(typeof HUB_TABS)[number]["key"]>("events");

  useEffect(() => {
    let pending: AbortController | undefined;
    const refresh = () => {
      pending?.abort();
      setD(null);
      setErr("");
      const token = getToken();
      if (!token) {
        setErr("Sign in and verify your university email to open your campus hub.");
        return;
      }
      const active = new AbortController();
      pending = active;
      api<Hub>(`/api/v1/campus/hub/${encodeURIComponent(campus)}`, { cache: "no-store", signal: active.signal })
        .then((hub) => { if (!active.signal.aborted && getToken() === token) setD(hub); })
        .catch(() => {
          if (!active.signal.aborted) setErr("This campus hub is not available. Open Campus to check your verified university.");
        });
    };
    refresh();
    window.addEventListener(SESSION_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      pending?.abort();
      window.removeEventListener(SESSION_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [campus]);

  if (err) return <div className="card mx-auto max-w-lg space-y-2 p-5"><p>{err}</p><Link href="/campus" className="text-gold">Open Campus</Link></div>;
  if (!d || d.campus.trim().toLowerCase() !== campus.trim().toLowerCase()) return <p>Loading…</p>;
  const list: HubEvent[] = d[tab] ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-10">
      <header>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Campus hub</p>
        <h1 className="font-display text-5xl">{d.campus}</h1>
        <p className="mt-2 text-paper/70">Everything happening on campus: societies, church and gospel, free events and attendance registers.</p>
      </header>

      {d.attendance.length > 0 && (
        <section className="card space-y-2 p-5">
          <h2 className="text-xs uppercase tracking-[0.2em] text-paper/70">Sign the register</h2>
          {d.attendance.map((a) => (
            <Link key={a.id} href={a.link} className="flex justify-between gap-3 text-sm hover:text-gold">
              <span>{a.title}</span><span className="text-paper/70">{shortDate(a.startDateTime)}</span>
            </Link>
          ))}
        </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap gap-2" role="tablist">
          {HUB_TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={`rounded-full px-4 py-2 text-sm ${tab === t.key ? "bg-gold text-ink" : "border border-paper/20"}`}>
              {t.label} ({d[t.key]?.length ?? 0})
            </button>
          ))}
        </div>
        {!list.length && <p className="text-paper/70">Nothing here yet. Check back soon.</p>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <InfiniteList>
            {list.map((e) => (
            <Link key={e.id} href={`/events/${e.slug}`} className="card block p-4 hover:border-gold">
              <p className="font-semibold">{e.title}</p>
              <p className="text-xs text-paper/70">{shortDate(e.startDateTime)}{e.venue ? ` · ${e.venue}` : ""}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Badge tone={e.listingType === "external" ? "mute" : e.minPrice ? "gold" : "moss"}>
                  {e.listingType === "external" ? "Tickets sold elsewhere" : priceLabel(e.minPrice)}
                </Badge>
                {e.society && <Badge tone="mute">{e.society}</Badge>}
              </div>
            </Link>
          ))}
          </InfiniteList>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xs uppercase tracking-[0.2em] text-paper/70">Societies and organisations</h2>
        {!d.societies.length && <p className="text-paper/70">No approved societies yet. <Link href="/campus/societies" className="text-gold">Start one →</Link></p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <InfiniteList>
            {d.societies.map((s) => (
            <div key={s.id} className="card flex gap-4 p-4">
              {s.logoUrl ? <img src={s.logoUrl} alt="" className="h-12 w-12 rounded-full object-cover" /> : <div className="grid h-12 w-12 place-items-center rounded-full bg-gold/20 font-display">{s.name[0]}</div>}
              <div className="min-w-0">
                <p className="font-semibold">{s.name}</p>
                <p className="text-xs text-paper/70">{SOCIETY_KINDS[s.kind ?? "society"] ?? "Society"} · {s.members} members</p>
                {s.about && <p className="mt-1 line-clamp-2 text-sm text-paper/70">{s.about}</p>}
                <div className="mt-2 flex gap-3 text-xs">
                  {s.whatsappUrl && <a href={s.whatsappUrl} className="text-gold" rel="noopener noreferrer" target="_blank">WhatsApp</a>}
                  {s.instagram && <a href={`https://instagram.com/${s.instagram}`} className="text-gold" rel="noopener noreferrer" target="_blank">Instagram</a>}
                  {s.website && <a href={s.website} className="text-gold" rel="noopener noreferrer" target="_blank">Website</a>}
                </div>
              </div>
            </div>
          ))}
          </InfiniteList>
        </div>
      </section>
    </div>
  );
}

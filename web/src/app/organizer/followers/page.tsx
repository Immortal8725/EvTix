"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { api, getToken, when } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";
import { followButtonSnippet, followersLabel, growthPath, profilePath } from "@/lib/profiles";

type Growth = { slug: string; organizerId: string; name: string; followerCount: number; newInPeriod: number; days: { day: string; new: number; total: number }[] };
type Dash = { events: { id: string; title: string; status: string; startDateTime: string }[] };
type Artist = { id: string; name: string; slug: string; verified: boolean };
type Lineup = { artists: Artist[]; venue: { slug: string; name: string } | null };
type Presale = { followerPresaleAt: string | null; publicSaleAt: string | null; gate: string };

const toLocal = (iso: string | null) => (iso ? new Date(iso).toLocaleString("sv-SE", { timeZone: "Africa/Johannesburg" }).slice(0, 16).replace(" ", "T") : "");
const fromLocal = (v: string) => (v ? new Date(v + ":00+02:00").toISOString() : null);

export default function FollowersPage() {
  const [g, setG] = useState<Growth | null>(null);
  const [days, setDays] = useState(30);
  const [dash, setDash] = useState<Dash | null>(null);
  const [err, setErr] = useState("");
  const [origin, setOrigin] = useState("https://azantix.co.za");

  useEffect(() => {
    setOrigin(window.location.origin);
    if (!getToken()) return setErr("login");
    api<Dash>("/api/v1/organizer/dashboard").then(setDash).catch(() => {});
  }, []);
  useEffect(() => {
    if (!getToken()) return;
    api<Growth>(`/api/v1/organizer/followers?days=${days}`).then(setG).catch((e) => setErr(e.message));
  }, [days]);

  if (err === "login") return <Link href="/login?next=/organizer/followers" className="text-gold underline">Sign in</Link>;
  if (err) return <p className="text-danger">{err}</p>;
  if (!g) return <p>Counting your followers…</p>;

  const url = origin + profilePath("organiser", g.slug);
  const W = 600, H = 140;
  return (
    <div className="space-y-10">
      <div>
        <h1 className="font-display text-4xl">Followers</h1>
        <p className="mt-1 text-muted">
          {followersLabel(g.followerCount)} · +{g.newInPeriod} in the last {days} days. Followers hear about new events, sales opening,
          last tickets and a reminder the day before. You can&apos;t message them directly; Azantix sends these automatically when you publish.
        </p>
      </div>

      <section aria-label="Follower growth">
        <div className="mb-2 flex gap-2">
          {[7, 30, 90].map((d) => (
            <Button key={d} variant={d === days ? "gold" : "ghost"} onClick={() => setDays(d)}>{d} days</Button>
          ))}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-2xl border border-line bg-card" role="img" aria-label={`Followers grew to ${g.followerCount}`}>
          <path d={growthPath(g.days, W, H)} fill="none" stroke="var(--gold, #d4a72c)" strokeWidth={3} />
        </svg>
      </section>

      <section className="grid gap-6 md:grid-cols-[auto_1fr]">
        <div className="rounded-2xl bg-white p-3"><QRCodeSVG value={url} size={150} /></div>
        <div className="space-y-3">
          <h2 className="font-display text-2xl">Share your page</h2>
          <p className="break-all text-gold">{url}</p>
          <div className="flex gap-2">
            <Button onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("Link copied"))}>Copy link</Button>
            <Link href={profilePath("organiser", g.slug)}><Button variant="ghost">View page</Button></Link>
          </div>
          <Field label="Follow button for your website">
            <textarea readOnly rows={3} className="w-full rounded-xl border border-line bg-ink p-3 font-mono text-xs" value={followButtonSnippet("organiser", g.slug, g.name, origin)} />
          </Field>
        </div>
      </section>

      <ArtistsAndLineup events={dash?.events ?? []} />
    </div>
  );
}

function ArtistsAndLineup({ events }: { events: Dash["events"] }) {
  const upcoming = events.filter((e) => new Date(e.startDateTime) > new Date());
  const [eventId, setEventId] = useState("");
  const [lineup, setLineup] = useState<Lineup>({ artists: [], venue: null });
  const [venueSlug, setVenueSlug] = useState("");
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Artist[]>([]);
  const [presale, setPresale] = useState({ at: "", pub: "" });

  useEffect(() => {
    if (!eventId) return;
    api<Lineup>(`/api/v1/organizer/events/${eventId}/lineup`).then((l) => { setLineup(l); setVenueSlug(l.venue?.slug ?? ""); }).catch(() => {});
    api<Presale>(`/api/v1/organizer/events/${eventId}/follower-presale`).then((p) => setPresale({ at: toLocal(p.followerPresaleAt), pub: toLocal(p.publicSaleAt) })).catch(() => setPresale({ at: "", pub: "" }));
  }, [eventId]);
  useEffect(() => {
    if (q.trim().length < 2) return setHits([]);
    const t = setTimeout(() => api<Artist[]>(`/api/v1/profiles/artists/search?q=${encodeURIComponent(q)}`).then(setHits).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [q]);

  const saveLineup = async (artists: Artist[]) => {
    try {
      const l = await api<Lineup>(`/api/v1/organizer/events/${eventId}/lineup`, { method: "PUT", body: JSON.stringify({ artistIds: artists.map((a) => a.id), venueSlug: venueSlug || null }) });
      setLineup(l);
      toast.success("Line-up saved");
    } catch (e) { toast.error((e as Error).message); }
  };
  const createArtist = async () => {
    try {
      const a = await api<Artist>("/api/v1/artists", { method: "POST", body: JSON.stringify({ name: q.trim() }) });
      setQ("");
      await saveLineup([...lineup.artists, a]);
    } catch (e) { toast.error((e as Error).message); }
  };
  const savePresale = async () => {
    try {
      const body = presale.at ? { followerPresaleAt: fromLocal(presale.at), publicSaleAt: fromLocal(presale.pub) } : {};
      await api(`/api/v1/organizer/events/${eventId}/follower-presale`, { method: "PUT", body: JSON.stringify(body) });
      toast.success(presale.at ? "Follower presale set" : "Presale cleared");
    } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <section className="space-y-4">
      <h2 className="font-display text-2xl">Line-up and follower presale</h2>
      <Field label="Event">
        <select className="w-full rounded-xl border border-line bg-ink p-3" value={eventId} onChange={(e) => setEventId(e.target.value)}>
          <option value="">Choose an upcoming event</option>
          {upcoming.map((e) => <option key={e.id} value={e.id}>{e.title} · {when(e.startDateTime)}</option>)}
        </select>
      </Field>
      {eventId && (
        <>
          <div className="flex flex-wrap gap-2">
            {lineup.artists.map((a) => (
              <span key={a.id} className="rounded-full border border-line px-3 py-1 text-sm">
                {a.name}{" "}
                <button aria-label={`Remove ${a.name}`} onClick={() => saveLineup(lineup.artists.filter((x) => x.id !== a.id))}>×</button>
              </span>
            ))}
          </div>
          <Field label="Tag an artist">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" />
          </Field>
          {q.trim().length >= 2 && (
            <ul className="space-y-1 text-sm">
              {hits.filter((h) => !lineup.artists.some((a) => a.id === h.id)).map((h) => (
                <li key={h.id}><button className="underline" onClick={() => { setQ(""); saveLineup([...lineup.artists, h]); }}>{h.name}{h.verified ? " ✓" : ""}</button></li>
              ))}
              {!hits.some((h) => h.name.toLowerCase() === q.trim().toLowerCase()) && (
                <li><button className="text-gold underline" onClick={createArtist}>Create artist page for “{q.trim()}”</button></li>
              )}
            </ul>
          )}
          <Field label="Venue page (slug)">
            <div className="flex gap-2">
              <Input value={venueSlug} onChange={(e) => setVenueSlug(e.target.value)} placeholder="e.g. the-orbit" />
              <Button variant="ghost" onClick={() => saveLineup(lineup.artists)}>Save</Button>
            </div>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Followers can buy from">
              <Input type="datetime-local" value={presale.at} onChange={(e) => setPresale({ ...presale, at: e.target.value })} />
            </Field>
            <Field label="Everyone else from">
              <Input type="datetime-local" value={presale.pub} onChange={(e) => setPresale({ ...presale, pub: e.target.value })} />
            </Field>
          </div>
          <p className="text-xs text-muted">Times are SAST. Checked at checkout, so non-followers can&apos;t buy early. Leave both empty to clear.</p>
          <Button onClick={savePresale}>Save presale</Button>
        </>
      )}
    </section>
  );
}

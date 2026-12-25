"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { embedSnippets } from "@/lib/trust";
import { Badge, Button, Field, Input, Select, Textarea } from "@/components/ui";

type Key = { id: string; name: string; prefix: string; createdAt: string; lastUsedAt?: string; revokedAt?: string };
type OrgEvent = { id: string; title: string; slug?: string; status?: string };

const date = (iso?: string) => (iso ? new Date(iso).toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg", dateStyle: "medium", timeStyle: "short" }) : "never");

function Snippet({ label, value }: { label: string; value: string }) {
  return (
    <Field label={label}>
      <div className="space-y-2">
        <Textarea readOnly value={value} rows={3} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
        <Button
          variant="ghost"
          onClick={() => navigator.clipboard?.writeText(value).then(() => toast.success("Copied"), () => toast.error("Select the text and copy it"))}
        >
          Copy
        </Button>
      </div>
    </Field>
  );
}

/** Organiser tools for selling on their own website: embed snippets and read-only API keys. */
export default function DevelopersPage() {
  const [keys, setKeys] = useState<Key[]>([]);
  const [events, setEvents] = useState<OrgEvent[]>([]);
  const [slug, setSlug] = useState("");
  const [label, setLabel] = useState("Buy tickets");
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState("");
  const [origin, setOrigin] = useState("https://azantix.co.za");
  const [error, setError] = useState("");

  const loadKeys = () => api<Key[]>("/api/v1/organizer/api-keys").then(setKeys).catch((e) => setError(e.message));
  useEffect(() => {
    if (!getToken()) return;
    setOrigin(window.location.origin);
    loadKeys();
    api<{ events: OrgEvent[] }>("/api/v1/organizer/events")
      .then((r) => {
        setEvents(r.events.filter((e) => e.slug));
        setSlug(r.events.find((e) => e.slug)?.slug || "");
      })
      .catch(() => undefined);
  }, []);

  async function create() {
    try {
      const r = await api<{ key: string }>("/api/v1/organizer/api-keys", { method: "POST", body: JSON.stringify({ name }) });
      setFresh(r.key);
      setName("");
      loadKeys();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function revoke(k: Key) {
    if (!window.confirm(`Revoke ${k.name}? Sites using it stop getting events straight away.`)) return;
    try {
      await api(`/api/v1/organizer/api-keys/${k.id}`, { method: "DELETE" });
      toast.success("Key revoked");
      loadKeys();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (!getToken()) return <Link href="/login?next=/organizer/developers" className="text-gold">Sign in</Link>;
  const s = embedSnippets(origin, slug || "your-event", label);

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Developers</p>
        <h1 className="font-display text-4xl">Sell on your own website</h1>
        <p className="mt-2 text-paper/80">Paste a snippet into your site, or pull your events into it with the API. Checkout, refunds and the gate still run on Azantix.</p>
      </div>

      <section className="card space-y-4 p-5">
        <h2 className="font-display text-3xl">Buy tickets button and embed</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Event">
            <Select value={slug} onChange={(e) => setSlug(e.target.value)}>
              {!events.length && <option value="">No published events yet</option>}
              {events.map((e) => (
                <option key={e.id} value={e.slug}>{e.title}</option>
              ))}
            </Select>
          </Field>
          <Field label="Button text">
            <Input value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-line p-4">
          <span className="text-sm text-paper/75">Preview:</span>
          <span className="rounded-full px-5 py-2.5 font-semibold" style={{ background: "#059669", color: "#121212" }}>{label || "Buy tickets"}</span>
        </div>
        <Snippet label="Button (opens tickets in a pop-up on your page)" value={s.button} />
        <Snippet label="Ticket box (script)" value={s.script} />
        <Snippet label="Ticket box (iframe, for site builders that block scripts)" value={s.iframe} />
        <p className="text-xs text-paper/70">
          Limit which websites may embed your event under{" "}
          {events.find((e) => e.slug === slug) ? (
            <Link className="text-gold underline" href={`/organizer/events/${events.find((e) => e.slug === slug)!.id}/house`}>Shop, queue, seats</Link>
          ) : (
            "Shop, queue, seats"
          )}
          .
        </p>
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="font-display text-3xl">API keys</h2>
        <p className="text-sm text-paper/80">
          Read-only. A key lists your published, upcoming events with prices and ticket links. We store only a scrambled copy, so copy a new key straight away.
        </p>
        {error && <p className="text-sm text-danger">{error}</p>}
        {fresh && (
          <div className="space-y-2 rounded-2xl border border-gold p-4" role="status">
            <p className="font-semibold">Your new key. It won&apos;t be shown again.</p>
            <Input readOnly value={fresh} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
            <div className="flex gap-2">
              <Button onClick={() => navigator.clipboard?.writeText(fresh).then(() => toast.success("Copied"))}>Copy key</Button>
              <Button variant="ghost" onClick={() => setFresh("")}>I&apos;ve saved it</Button>
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[200px] flex-1">
            <Field label="Key name">
              <Input value={name} maxLength={80} placeholder="e.g. Club website" onChange={(e) => setName(e.target.value)} />
            </Field>
          </div>
          <Button onClick={create} disabled={keys.filter((k) => !k.revokedAt).length >= 5}>Create key</Button>
        </div>
        <ul className="space-y-2">
          {keys.map((k) => (
            <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line p-3">
              <div>
                <p className="font-semibold">
                  {k.name} <span className="font-mono text-xs text-paper/70">{k.prefix}…</span>
                </p>
                <p className="text-xs text-paper/70">Created {date(k.createdAt)} · last used {date(k.lastUsedAt)}</p>
              </div>
              {k.revokedAt ? <Badge tone="mute">Revoked</Badge> : <Button variant="ghost" onClick={() => revoke(k)}>Revoke</Button>}
            </li>
          ))}
          {!keys.length && !error && <li className="text-sm text-paper/70">No keys yet.</li>}
        </ul>
        <Snippet label="Example request" value={s.api} />
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">What the API returns</summary>
          <pre className="mt-2 overflow-x-auto rounded-xl bg-input p-3 text-xs">{`GET /api/v1/public/events
X-Api-Key: azx_live_…

{ "count": 1, "events": [ {
    "id": "…", "title": "…", "slug": "…",
    "startDateTime": "2026-12-05T17:00:00Z", "endDateTime": "…",
    "venueName": "…", "city": "…", "soldOut": false,
    "fromPrice": 150.00, "bannerImageUrl": "…",
    "url": "${origin}/events/…", "embedUrl": "${origin}/embed/…" } ] }`}</pre>
          <p className="mt-2 text-paper/75">Only published, upcoming events. No explorer data is ever exposed. Wrong or revoked keys get a 401.</p>
        </details>
      </section>
    </div>
  );
}

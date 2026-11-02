"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, upload } from "@/lib/api";
import { BlogPost, blogDate, blogPath, renderMarkdown } from "@/lib/blog";
import { askConfirm } from "@/components/dialog";
import { Badge, Button, Field, Input, Textarea } from "@/components/ui";

type Draft = { title: string; slug: string; excerpt: string; body: string; coverUrl: string; tags: string; eventId: string; artistId: string };
type Pick = { id: string; label: string };
const EMPTY: Draft = { title: "", slug: "", excerpt: "", body: "", coverUrl: "", tags: "", eventId: "", artistId: "" };

function toDraft(p: BlogPost): Draft {
  return {
    title: p.title, slug: p.slug, excerpt: p.excerpt || "", body: p.body || "", coverUrl: p.coverUrl || "", tags: p.tags.join(", "),
    eventId: p.eventId || "", artistId: p.artistId || "",
  };
}

/**
 * Blog editor for super admins and people given the Blog writer role. Hiding this page is not the check:
 * the API refuses every write from anyone else.
 */
export default function BlogWriterPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [editing, setEditing] = useState<BlogPost | null>(null);
  const [d, setD] = useState<Draft>(EMPTY);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [busy, setBusy] = useState(false);
  const [eventQ, setEventQ] = useState("");
  const [artistQ, setArtistQ] = useState("");
  const [eventHits, setEventHits] = useState<Pick[]>([]);
  const [artistHits, setArtistHits] = useState<Pick[]>([]);
  const [eventLabel, setEventLabel] = useState("");
  const [artistLabel, setArtistLabel] = useState("");

  const load = useCallback(async () => {
    try {
      const me = await api<{ canWrite: boolean }>("/api/v1/blog-admin/me");
      setAllowed(me.canWrite);
      if (me.canWrite) setPosts(await api<BlogPost[]>("/api/v1/blog-admin/posts"));
    } catch {
      setAllowed(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function open(p: BlogPost | null) {
    setEditing(p);
    setD(p ? toDraft(p) : EMPTY);
    setEventLabel(p?.event?.title || "");
    setArtistLabel(p?.artist?.name || "");
    setTab("write");
  }

  async function openExisting(id: string) {
    try {
      open(await api<BlogPost>(`/api/v1/blog-admin/posts/${id}`));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const payload = () => ({ ...d, tags: d.tags.split(",").map((t) => t.trim()).filter(Boolean) });

  async function save(): Promise<BlogPost | null> {
    setBusy(true);
    try {
      const saved = editing
        ? await api<BlogPost>(`/api/v1/blog-admin/posts/${editing.id}`, { method: "PUT", body: JSON.stringify(payload()) })
        : await api<BlogPost>("/api/v1/blog-admin/posts", { method: "POST", body: JSON.stringify(payload()) });
      setEditing(saved);
      setD(toDraft(saved));
      toast.success("Draft saved");
      load();
      return saved;
    } catch (e) {
      toast.error((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function setPublished(on: boolean) {
    const saved = await save();
    if (!saved) return;
    if (on && !(await askConfirm("Publish this story? Anyone will be able to read and share it.", { confirmLabel: "Publish" }))) return;
    try {
      const p = await api<BlogPost>(`/api/v1/blog-admin/posts/${saved.id}/${on ? "publish" : "unpublish"}`, { method: "POST" });
      setEditing(p);
      toast.success(on ? "Published" : "Moved back to drafts");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function remove() {
    if (!editing) return;
    if (!(await askConfirm(`Delete "${editing.title}"? This can't be undone.`, { confirmLabel: "Delete", danger: true }))) return;
    try {
      await api(`/api/v1/blog-admin/posts/${editing.id}`, { method: "DELETE" });
      toast.success("Deleted");
      open(null);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function cover(file?: File) {
    if (!file) return;
    try {
      const r = await upload<{ url: string }>("/api/v1/blog-admin/cover", file);
      setD((x) => ({ ...x, coverUrl: r.url }));
      toast.success("Cover photo added");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function findEvents() {
    try {
      const r = await api<{ events: { id: string; title: string }[] }>(`/api/v1/events?q=${encodeURIComponent(eventQ)}`);
      setEventHits((r.events || []).slice(0, 8).map((e) => ({ id: e.id, label: e.title })));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function findArtists() {
    try {
      const r = await api<{ id: string; name: string }[]>(`/api/v1/profiles/artists/search?q=${encodeURIComponent(artistQ)}`);
      setArtistHits(r.slice(0, 8).map((a) => ({ id: a.id, label: a.name })));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (allowed === null) return <p className="text-muted">Loading…</p>;
  if (!allowed) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-line bg-card p-8 text-center">
        <h1 className="font-display text-2xl">Blog writers only</h1>
        <p className="mt-2 text-muted">Ask a super admin to give your number the Blog writer role, then sign in again.</p>
        <Link href="/login?next=/blog/write" className="mt-4 inline-block text-gold underline">Sign in</Link>
      </div>
    );
  }

  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setD((x) => ({ ...x, [k]: e.target.value }));

  return (
    <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
      <aside>
        <div className="flex items-center justify-between">
          <h1 className="font-display text-2xl">Blog</h1>
          <Button variant="ghost" onClick={() => open(null)}>New</Button>
        </div>
        <ul className="mt-4 grid gap-2">
          {posts.map((p) => (
            <li key={p.id}>
              <button onClick={() => openExisting(p.id)} className={`w-full rounded-xl border p-3 text-left text-sm ${editing?.id === p.id ? "border-gold" : "border-line"}`}>
                <span className="block font-semibold">{p.title}</span>
                <span className="mt-1 flex items-center gap-2 text-xs text-muted">
                  <Badge tone={p.status === "published" ? "moss" : "mute"}>{p.status === "published" ? "Published" : "Draft"}</Badge>
                  {blogDate(p.publishedAt || p.updatedAt)}
                </span>
              </button>
            </li>
          ))}
          {posts.length === 0 ? <li className="text-sm text-muted">No posts yet.</li> : null}
        </ul>
      </aside>

      <section>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Button variant={tab === "write" ? "gold" : "ghost"} onClick={() => setTab("write")}>Write</Button>
          <Button variant={tab === "preview" ? "gold" : "ghost"} onClick={() => setTab("preview")}>Preview</Button>
          {editing ? <Badge tone={editing.status === "published" ? "moss" : "mute"}>{editing.status === "published" ? "Published" : "Draft"}</Badge> : null}
          {editing?.status === "published" ? <Link href={blogPath(editing.slug)} className="text-sm text-gold underline">View live</Link> : null}
        </div>

        {tab === "write" ? (
          <div className="grid gap-4">
            <Field label="Title"><Input value={d.title} onChange={set("title")} maxLength={160} placeholder="Five shows to catch in Joburg this month" /></Field>
            <Field label="Link name (optional)"><Input value={d.slug} onChange={set("slug")} placeholder="made from the title if left empty" /></Field>
            <Field label="Summary for share previews"><Textarea value={d.excerpt} onChange={set("excerpt")} maxLength={300} rows={2} /></Field>
            <Field label="Story (markdown: # heading, **bold**, *italics*, [link](https://…), - lists, > quotes)">
              <Textarea value={d.body} onChange={set("body")} rows={16} className="font-mono" />
            </Field>
            <Field label="Tags, separated by commas"><Input value={d.tags} onChange={set("tags")} placeholder="amapiano, cape town" /></Field>
            <Field label="Cover photo">
              <div className="flex flex-wrap items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {d.coverUrl ? <img src={d.coverUrl} alt="" className="h-20 w-36 rounded-lg object-cover" /> : null}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => cover(e.target.files?.[0])} />
                {d.coverUrl ? <Button variant="ghost" onClick={() => setD((x) => ({ ...x, coverUrl: "" }))}>Remove</Button> : null}
              </div>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Linked event (optional)">
                <div className="flex gap-2"><Input value={eventQ} onChange={(e) => setEventQ(e.target.value)} placeholder="Search events" /><Button variant="ghost" onClick={findEvents}>Find</Button></div>
                {d.eventId ? <p className="mt-1 text-sm">Linked: {eventLabel || d.eventId} · <button className="underline" onClick={() => setD((x) => ({ ...x, eventId: "" }))}>remove</button></p> : null}
                {eventHits.map((h) => <button key={h.id} className="block text-left text-sm text-gold" onClick={() => { setD((x) => ({ ...x, eventId: h.id })); setEventLabel(h.label); setEventHits([]); }}>{h.label}</button>)}
              </Field>
              <Field label="Linked artist (optional)">
                <div className="flex gap-2"><Input value={artistQ} onChange={(e) => setArtistQ(e.target.value)} placeholder="Search artists" /><Button variant="ghost" onClick={findArtists}>Find</Button></div>
                {d.artistId ? <p className="mt-1 text-sm">Linked: {artistLabel || d.artistId} · <button className="underline" onClick={() => setD((x) => ({ ...x, artistId: "" }))}>remove</button></p> : null}
                {artistHits.map((h) => <button key={h.id} className="block text-left text-sm text-gold" onClick={() => { setD((x) => ({ ...x, artistId: h.id })); setArtistLabel(h.label); setArtistHits([]); }}>{h.label}</button>)}
              </Field>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-line bg-card p-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {d.coverUrl ? <img src={d.coverUrl} alt="" className="mb-6 w-full rounded-xl object-cover" /> : null}
            <h2 className="font-display text-3xl">{d.title || "Untitled"}</h2>
            <div className="blog-body mt-6" dangerouslySetInnerHTML={{ __html: renderMarkdown(d.body) }} />
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <Button onClick={save} disabled={busy}>Save draft</Button>
          {editing?.status === "published" ? (
            <Button variant="ghost" onClick={() => setPublished(false)} disabled={busy}>Unpublish</Button>
          ) : (
            <Button variant="ghost" onClick={() => setPublished(true)} disabled={busy}>Publish</Button>
          )}
          {editing ? <Button variant="ember" onClick={remove} disabled={busy}>Delete</Button> : null}
        </div>
      </section>
    </div>
  );
}

"use client";

import { FormEvent, useEffect, useState } from "react";
import { api, getToken, SESSION_EVENT, upload, when } from "@/lib/api";
import { Button } from "@/components/ui";

type Photo = { id: string; caption: string | null; status: "pending" | "published" | "removed"; createdAt: string; owned: boolean; photoUrl?: string; reportCount?: number };
type PhotoFeed = { posts: Photo[]; myPosts: Photo[]; canPost: boolean; canModerate: boolean };
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function PhotoImage({ path, alt, session }: { path: string; alt: string; session: number }) {
  const [img, setImg] = useState<{ url: string; session: number } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const control = new AbortController();
    let objectUrl: string | null = null;
    setImg(null);
    setFailed(false);
    const token = getToken();
    fetch(path, { signal: control.signal, cache: "no-store", headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(async (res) => {
        if (!res.ok || !/^image\/jpeg(?:;|$)/i.test(res.headers.get("content-type") ?? "")) throw Error("Photo unavailable");
        const blob = await res.blob();
        if (control.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setImg({ url: objectUrl, session });
      })
      .catch(() => { if (!control.signal.aborted) setFailed(true); });
    return () => {
      control.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path, session]);
  if (failed) return <p className="p-4 text-sm text-muted">This photo is unavailable.</p>;
  if (img?.session !== session) return <div className="aspect-[4/3] bg-input" aria-hidden="true" />;
  // Images must be fetched with the viewer's access. Never put the API URL directly in an img tag.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={img.url} alt={alt} className="aspect-[4/3] w-full object-contain bg-input" loading="lazy" />;
}

export function EventCommunityPhotos({ eventId }: { eventId: string }) {
  const root = UUID.test(eventId) ? `/api/v1/events/${eventId}/community-photos` : null;
  const [feed, setFeed] = useState<PhotoFeed | null>(null);
  const [review, setReview] = useState<Photo[] | null>(null);
  const [session, setSession] = useState(0);
  const [noted, setNoted] = useState("");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [caption, setCaption] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [reason, setReason] = useState("");
  const [target, setTarget] = useState<{ id: string; action: "report" | "remove" } | null>(null);

  useEffect(() => {
    const refreshSession = () => {
      setFeed(null); setReview(null); setFile(null); setCaption(""); setConsent(false); setTarget(null); setReason(""); setNoted(""); setError("");
      setSession((value) => value + 1);
    };
    window.addEventListener(SESSION_EVENT, refreshSession);
    window.addEventListener("storage", refreshSession);
    return () => {
      window.removeEventListener(SESSION_EVENT, refreshSession);
      window.removeEventListener("storage", refreshSession);
    };
  }, []);

  useEffect(() => {
    if (!root) return;
    const c = new AbortController();
    setLoadError(false);
    api<PhotoFeed>(root, { cache: "no-store", signal: c.signal })
      .then((data) => { if (!c.signal.aborted) setFeed(data); })
      .catch(() => { if (!c.signal.aborted) setLoadError(true); });
    return () => c.abort();
  }, [root, session]);

  function refresh() {
    setFeed(null);
    setReview(null);
    setSession((v) => v + 1);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!root || !feed?.canPost || !file || !consent || busy) return;
    if (file.size > 2 * 1024 * 1024 || !["image/jpeg", "image/png"].includes(file.type)) {
      setError("Choose a JPG or PNG up to 2 MB."); return;
    }
    const form = e.currentTarget;
    const token = getToken();
    setBusy(true); setError(""); setNoted("");
    try {
      await upload(root, file, { consent: "true", caption: caption.trim() });
      if (getToken() !== token) return;
      form.reset(); setCaption(""); setFile(null); setConsent(false);
      setNoted("Photo submitted. The organiser will review it before it appears.");
      refresh();
    } catch (e) { if (getToken() === token) setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function request(path: string, options: RequestInit, message: string) {
    if (busy || !root) return;
    const token = getToken();
    setBusy(true); setError(""); setNoted("");
    try {
      await api(path, options);
      if (getToken() !== token) return;
      setNoted(message); setReason(""); setTarget(null); refresh();
    } catch (e) { if (getToken() === token) setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function loadReview() {
    if (!root || !feed?.canModerate || busy) return;
    const token = getToken();
    setBusy(true); setError("");
    try {
      const data = await api<{ posts: Photo[] }>(`${root}/review`, { cache: "no-store" });
      if (getToken() === token) setReview(data.posts);
    } catch (e) { if (getToken() === token) setError((e as Error).message); }
    finally { setBusy(false); }
  }

  function card(photo: Photo, moderator = false) {
    if (!root || !UUID.test(photo.id)) return null;
    const p = `${root}/${photo.id}`;
    return (
      <li key={photo.id} className="overflow-hidden rounded-2xl border border-line bg-card">
        {photo.photoUrl && <PhotoImage path={`${p}/image`} alt={photo.caption || "Event photo"} session={session} />}
        <div className="space-y-2 p-3 text-sm">
          {photo.caption && <p className="whitespace-pre-wrap break-words">{photo.caption}</p>}
          <p className="text-xs text-muted">{when(photo.createdAt)}{photo.status === "pending" ? " · Awaiting review" : ""}{photo.status === "removed" ? " · Removed" : ""}</p>
          <div className="flex flex-wrap gap-3">
            {photo.owned && photo.status !== "removed" && (
              <button type="button" className="underline" disabled={busy} onClick={() => {
                if (window.confirm("Delete your photo permanently?")) void request(p, { method: "DELETE" }, "Photo removed.");
              }}>Delete photo</button>
            )}
            {!moderator && !photo.owned && photo.status === "published" && getToken() && (
              <button type="button" className="underline" disabled={busy} onClick={() => { setTarget({ id: photo.id, action: "report" }); setReason(""); }}>Report photo</button>
            )}
            {moderator && photo.status === "pending" && <Button disabled={busy}
              onClick={() => request(`${p}/moderate`, { method: "POST", body: JSON.stringify({ action: "approve" }) }, "Photo approved.")}>Approve photo</Button>}
            {moderator && <button type="button" className="underline" disabled={busy}
              onClick={() => { setTarget({ id: photo.id, action: "remove" }); setReason(""); }}>Remove from event</button>}
          </div>
        </div>
      </li>
    );
  }

  if (!root || loadError || !feed) return null;
  return (
    <section id="event-photos" aria-labelledby="event-photos-heading" className="mt-8 space-y-4">
      <div>
        <h2 id="event-photos-heading" className="font-display text-2xl">Event photos</h2>
        <p className="text-sm text-muted">Moments shared by people who were there, reviewed by the organiser.</p>
      </div>
      {noted && <p role="status" className="text-sm">{noted}</p>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {feed.canPost && (
        <form onSubmit={submit} className="space-y-3 rounded-2xl border border-line bg-card p-4">
          <label className="block text-sm font-semibold">Share a photo
            <input className="mt-1 block w-full" type="file" accept="image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} required />
          </label>
          <p className="text-xs text-muted">One JPG or PNG, up to 2 MB. The photo is reviewed before it appears.</p>
          <label className="block text-sm">Caption (optional)
            <textarea className="mt-1 block w-full rounded-lg border border-line bg-input p-2" value={caption} maxLength={220} onChange={(e) => setCaption(e.target.value)} />
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
            I have permission to share this photo from the people shown in it.
          </label>
          <Button type="submit" disabled={busy || !file || !consent}>Submit photo</Button>
        </form>
      )}
      {target && (
        <form className="space-y-2 rounded-xl border border-line p-3" onSubmit={(e) => {
          e.preventDefault();
          if (!UUID.test(target.id) || !reason.trim()) return;
          const remove = target.action === "remove";
          void request(`${root}/${target.id}/${remove ? "moderate" : "report"}`, {
            method: "POST", body: JSON.stringify({ ...(remove ? { action: "remove" } : {}), reason: reason.trim() }),
          }, remove ? "Photo removed from the event." : "Report sent.");
        }}>
          <label className="block text-sm">Reason
            <textarea autoFocus className="mt-1 block w-full rounded-lg border border-line bg-input p-2" maxLength={220} value={reason} onChange={(e) => setReason(e.target.value)} required />
          </label>
          <div className="flex gap-2"><Button type="submit" disabled={busy || !reason.trim()}>{target.action === "remove" ? "Remove photo" : "Send report"}</Button>
            <Button type="button" variant="ghost" onClick={() => { setTarget(null); setReason(""); }}>Cancel</Button></div>
        </form>
      )}
      {feed.posts.length === 0 ? <p className="text-sm text-muted">No photos have been approved yet.</p>
        : <ul className="grid gap-3 sm:grid-cols-2">{feed.posts.map((p) => card(p))}</ul>}
      {feed.myPosts.some((p) => p.status !== "published") && <div><h3 className="mb-2 font-semibold">Your submissions</h3>
        <ul className="grid gap-3 sm:grid-cols-2">{feed.myPosts.filter((p) => p.status !== "published").map((p) => card(p))}</ul>
      </div>}
      {feed.canModerate && <div className="space-y-2 border-t border-line pt-3">
        <Button type="button" variant="ghost" disabled={busy} onClick={loadReview}>Review event photos</Button>
        {review && (review.length ? <ul className="grid gap-3 sm:grid-cols-2">{review.map((p) => card(p, true))}</ul>
          : <p className="text-sm text-muted">No photos are awaiting review.</p>)}
      </div>}
    </section>
  );
}

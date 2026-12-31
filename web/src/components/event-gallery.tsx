"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, upload } from "@/lib/api";
import { type Gallery, photoProblem } from "@/lib/media";
import { Button, Input } from "@/components/ui";

/** Official photos from the organiser and the photographers hired for the event. Everyone can view. */
export function EventGallery({ eventId }: { eventId: string }) {
  const [g, setG] = useState<Gallery | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    api<Gallery>(`/api/v1/events/${eventId}/gallery`).then(setG).catch(() => {});
  }, [eventId]);

  async function send() {
    const problem = photoProblem(file);
    if (problem || !file) return toast.error(problem || "Choose a photo to upload");
    setBusy(true);
    try {
      setG(await upload<Gallery>(`/api/v1/events/${eventId}/gallery`, file, { caption }));
      setFile(null);
      setCaption("");
      toast.success("Photo added to the gallery");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("Remove this photo from the gallery?")) return;
    try {
      setG(await api<Gallery>(`/api/v1/events/${eventId}/gallery/${id}`, { method: "DELETE" }));
      setOpen(null);
      toast.success("Photo removed");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (!g || (!g.photos.length && !g.canUpload)) return null;
  const shown = open == null ? null : g.photos[open];

  return (
    <section className="mt-10 space-y-4" data-testid="event-gallery">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl">Event gallery</h2>
          <p className="text-sm text-muted">Official photos from the organiser and the event photographers.</p>
        </div>
        <span className="text-sm text-muted">{g.photos.length} {g.photos.length === 1 ? "photo" : "photos"}</span>
      </div>
      {g.canUpload && (
        <div className="card flex flex-wrap items-center gap-3 p-4">
          {g.open ? (
            <>
              <input type="file" accept="image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] || null)} />
              <div className="min-w-[12rem] flex-1">
                <Input placeholder="Caption (optional)" maxLength={160} value={caption} onChange={(e) => setCaption(e.target.value)} />
              </div>
              <Button disabled={busy || !file} onClick={send}>{busy ? "Uploading…" : "Add to gallery"}</Button>
            </>
          ) : (
            <p className="text-sm text-muted">You can add photos once the event starts.</p>
          )}
        </div>
      )}
      {g.photos.length > 0 && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {g.photos.map((p, i) => (
            <button key={p.id} type="button" className="overflow-hidden rounded-xl border border-[var(--line)]" onClick={() => setOpen(i)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.thumbUrl} alt={p.caption || "Event photo"} loading="lazy" className="aspect-square w-full object-cover" />
            </button>
          ))}
        </div>
      )}
      {shown && (
        <div data-chrome-lock className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" onClick={() => setOpen(null)}>
          <div className="max-h-full max-w-4xl space-y-3" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shown.url} alt={shown.caption || "Event photo"} className="max-h-[78vh] w-auto rounded-xl" />
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-paper">
              <span>{shown.caption}{shown.caption && shown.by ? " · " : ""}<span className="text-muted">{shown.by}</span></span>
              <span className="flex gap-3">
                <a className="text-gold underline" href={shown.url} target="_blank" rel="noreferrer">Full size</a>
                {g.canRemove && <button type="button" className="text-red-400 underline" onClick={() => remove(shown.id)}>Remove</button>}
                <button type="button" className="underline" onClick={() => setOpen(null)}>Close</button>
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

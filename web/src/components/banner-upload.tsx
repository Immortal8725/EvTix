"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { uploadWithProgress } from "@/lib/api";
import { aspectHint, bannerLinkOk, fitWithin, posterProblem, POSTER_SHRINK_EDGE, shouldShrink } from "@/lib/media";
import { Field, Input } from "@/components/ui";

type Loaded = { blob: Blob; name: string; width: number; height: number };

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That image could not be opened. Try a JPG, PNG or WebP."));
    img.src = src;
  });
}

/** Reads the size and, for big phone photos, shrinks to 2400 px JPEG in the browser (this also drops EXIF/GPS early). */
async function prepare(file: File, preview: string): Promise<Loaded> {
  const img = await loadImage(preview);
  const w = img.naturalWidth, h = img.naturalHeight;
  if (!shouldShrink(file.size, w, h)) return { blob: file, name: file.name, width: w, height: h };
  const size = fitWithin(w, h, POSTER_SHRINK_EDGE);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { blob: file, name: file.name, width: w, height: h };
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.drawImage(img, 0, 0, size.width, size.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.88));
  return blob ? { blob, name: file.name.replace(/\.\w+$/, "") + ".jpg", width: size.width, height: size.height } : { blob: file, name: file.name, width: w, height: h };
}

/**
 * Event poster: pick or drag an image from the device (on phones this opens the camera roll or camera), preview it
 * in the 16:9 banner shape, and upload with progress. Pasting a link stays available as a secondary option.
 * eventId attaches the poster to an existing event straight away.
 */
export function BannerUpload({ value, onChange, eventId, uploadPath, hideLink }: { value: string; onChange: (url: string) => void; eventId?: string; uploadPath?: string; hideLink?: boolean }) {
  const [progress, setProgress] = useState<number | null>(null);
  const [local, setLocal] = useState<string | null>(null);
  const [dims, setDims] = useState<{ width: number; height: number } | null>(null);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const busy = progress !== null;

  useEffect(() => () => { if (local) URL.revokeObjectURL(local); }, [local]);

  async function pick(file: File | undefined) {
    setError("");
    const problem = posterProblem(file);
    if (problem || !file) {
      setError(problem || "Choose a poster to upload");
      return;
    }
    const preview = URL.createObjectURL(file);
    setLocal(preview);
    setProgress(0);
    try {
      const ready = await prepare(file, preview);
      setDims({ width: ready.width, height: ready.height });
      const late = posterProblem({ type: ready.blob.type || file.type, size: ready.blob.size }, { afterShrink: true });
      if (late) throw new Error(late);
      const path = uploadPath || (eventId ? `/api/v1/organizer/events/${eventId}/banner` : "/api/v1/organizer/media/banner");
      const r = await uploadWithProgress<{ url: string }>(path, ready.blob, ready.name, setProgress);
      onChange(r.url);
      setLocal(null);
      toast.success(eventId || uploadPath ? "Poster replaced" : "Poster uploaded");
    } catch (e) {
      setLocal(null);
      setError((e as Error).message);
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  }

  const shown = local || value;
  const hint = dims ? aspectHint(dims.width, dims.height) : null;

  return (
    <div className="space-y-2 md:col-span-2" data-testid="banner-upload">
      <span className="text-xs uppercase tracking-[0.18em] text-paper/70">Event poster</span>
      <label
        data-testid="poster-drop"
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (!busy) pick(e.dataTransfer.files?.[0]); }}
        className={`relative block aspect-video w-full cursor-pointer overflow-hidden rounded-2xl border-2 border-dashed transition ${drag ? "border-gold bg-gold/10" : "border-[var(--line)]"} ${busy ? "cursor-wait" : ""}`}
      >
        {shown ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shown} alt="Poster preview" className="absolute inset-0 h-full w-full object-cover" onLoad={(e) => {
              if (!local) setDims({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight });
            }} />
            {/* Safe area: cards trim the edges, so keep the title and date inside this guide. */}
            <span aria-hidden className="pointer-events-none absolute inset-[8%] rounded-xl border border-dotted border-white/70" />
          </>
        ) : (
          <span className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-muted">
            <span>
              <span className="block text-base font-semibold text-paper">Drop your poster here, or tap to choose</span>
              <span className="mt-1 block">From your phone&apos;s gallery or camera, or your computer. Wide 16:9 (1600 × 900) looks best.</span>
            </span>
          </span>
        )}
        {busy && (
          <span className="absolute inset-x-0 bottom-0 bg-ink/80 p-3" role="status" aria-live="polite">
            <span className="mb-1 block text-xs text-paper">Uploading… {Math.round((progress || 0) * 100)}%</span>
            <span className="block h-2 overflow-hidden rounded-full bg-white/20">
              <span className="block h-full bg-gold transition-all" style={{ width: `${Math.round((progress || 0) * 100)}%` }} />
            </span>
          </span>
        )}
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy}
          aria-label="Choose a poster image" onChange={(e) => pick(e.target.files?.[0])} />
      </label>
      {hint?.text && !busy && <p className={`text-xs ${hint.tone === "ok" ? "text-muted" : "text-amber-400"}`} data-testid="poster-hint">{hint.text}</p>}
      {error && <p className="text-xs text-red-500" role="alert">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy} onClick={() => input.current?.click()}
          className="inline-flex items-center justify-center rounded-full bg-action px-5 py-2.5 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60">
          {busy ? "Uploading…" : value ? "Change poster" : "Choose poster"}
        </button>
        {value && !busy && (
          <button type="button" className="text-sm text-gold underline" onClick={() => { onChange(""); setDims(null); }}>Remove</button>
        )}
        <span className="text-xs text-muted">JPG, PNG or WebP, up to 5 MB. We remove location data and resize it for fast loading. No poster? We show a branded Azantix cover.</span>
      </div>
      {!hideLink && (<details className="rounded-xl border border-[var(--line)] px-3 py-2 text-sm" open={!!value && !value.includes("/media/") && /^https?:/.test(value) && !value.includes("supabase")}>
        <summary className="cursor-pointer text-muted">Or paste an image link instead</summary>
        <div className="pt-2">
          <Field label="Poster link">
            <Input value={value} placeholder="https://" onChange={(e) => onChange(e.target.value)} aria-invalid={!bannerLinkOk(value)} />
          </Field>
          {!bannerLinkOk(value) && <p className="text-xs text-red-500">Use a full https:// link</p>}
        </div>
      </details>)}
    </div>
  );
}

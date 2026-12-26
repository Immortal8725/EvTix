"use client";

import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { Camera, ImagePlus, RefreshCw, Trash2 } from "lucide-react";
import { uploadWithProgress } from "@/lib/api";
import {
  imageLinkOk,
  isPastedLink,
  CAMERA_INPUT_ATTRS,
  CHOOSE_PHOTO_LABEL,
  GALLERY_INPUT_ATTRS,
  PHOTO_UPLOAD_PATH,
  TAKE_PHOTO_LABEL,
  photoFileProblem,
  preparePhoto,
  takePickedFile,
} from "@/lib/photo-picker";

/**
 * A button-looking <label> bound to a hidden file input. Native label activation opens the Android camera/gallery
 * more reliably than a synthetic input.click() from a button handler. Keyboard users press Enter or Space.
 */
export function FilePickLabel({
  htmlFor,
  disabled = false,
  className,
  children,
  ...rest
}: {
  htmlFor: string;
  disabled?: boolean;
  className: string;
  children: ReactNode;
  "data-testid"?: string;
  "aria-label"?: string;
}) {
  function onKeyDown(e: KeyboardEvent<HTMLLabelElement>) {
    if (disabled) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      document.getElementById(htmlFor)?.click();
    }
  }
  return (
    <label
      htmlFor={disabled ? undefined : htmlFor}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      onKeyDown={onKeyDown}
      className={className + " cursor-pointer" + (disabled ? " pointer-events-none opacity-60" : "")}
      {...rest}
    >
      {children}
    </label>
  );
}

/**
 * Azantix photo picker: a prominent "Choose photo" button backed by <input type="file" accept="image/*"> so phones open
 * the gallery or camera straight away. Shows an instant preview with Change / Remove, upload progress and errors.
 * Pasting an https:// image link stays available as a small secondary option.
 */
export function PhotoPicker({
  value,
  onChange,
  label = "Photo",
  hint,
  disabled = false,
  preview = "wide",
  onBusyChange,
  uploadPath = PHOTO_UPLOAD_PATH,
}: {
  value: string;
  onChange: (url: string) => void;
  label?: string;
  hint?: string;
  disabled?: boolean;
  /** wide = post/cover photos, square = logos and menu item photos. */
  preview?: "wide" | "square";
  onBusyChange?: (busy: boolean) => void;
  uploadPath?: string;
}) {
  const id = useId();
  const [local, setLocal] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const busy = progress !== null;
  const galleryId = id + "-gallery";
  const cameraId = id + "-camera";

  useEffect(() => () => { if (local) URL.revokeObjectURL(local); }, [local]);
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);

  async function pick(file: File | undefined) {
    if (disabled || busy) return;
    setError("");
    const problem = photoFileProblem(file);
    if (problem || !file) {
      setError(problem || "Choose a photo from your gallery or files");
      return;
    }
    let objectUrl: string | null = null;
    try {
      objectUrl = URL.createObjectURL(file);
    } catch {
      objectUrl = null;
    }
    setLocal(objectUrl);
    setPreparing(true);
    setProgress(0);
    try {
      const ready = await preparePhoto(file);
      setPreparing(false);
      const r = await uploadWithProgress<{ url: string }>(uploadPath, ready.blob, ready.name, setProgress);
      if (!r?.url) throw new Error("The photo uploaded but no link came back. Please try again.");
      onChange(r.url);
      setLocal(null);
    } catch (e) {
      // Keep showing the chosen photo so the person sees what failed; Change lets them retry.
      const msg = (e as Error).message || "Upload failed. Please try again.";
      setError(msg.includes("Posters") ? msg.replace(/Posters/g, "Photos") : msg);
    } finally {
      setPreparing(false);
      setProgress(null);
    }
  }

  function remove() {
    setError("");
    setLocal(null);
    onChange("");
  }

  const shown = local || value;
  const frame = preview === "square" ? "aspect-square w-32 sm:w-36" : "aspect-[4/3] w-full sm:aspect-video";

  return (
    <div className="space-y-2" data-testid="photo-picker">
      <div className="flex items-center justify-between gap-2">
        <span id={id + "-label"} className="text-xs font-semibold text-muted">{label}</span>
        {hint && <span className="text-[11px] text-muted">{hint}</span>}
      </div>

      {shown ? (
        <div className="flex flex-wrap items-end gap-3">
          <div className={"relative overflow-hidden rounded-2xl border border-line bg-[var(--surface)] " + frame}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shown} alt={label + " preview"} className="absolute inset-0 h-full w-full object-cover" />
            {busy && (
              <span className="absolute inset-x-0 bottom-0 bg-ink/80 p-2.5" role="status" aria-live="polite">
                <span className="mb-1 block text-xs text-paper">{preparing ? "Preparing photo…" : "Uploading… " + Math.round((progress || 0) * 100) + "%"}</span>
                <span className="block h-1.5 overflow-hidden rounded-full bg-white/20">
                  <span className="block h-full bg-gold transition-all" style={{ width: Math.round((progress || 0) * 100) + "%" }} />
                </span>
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <FilePickLabel
              htmlFor={galleryId}
              disabled={busy || disabled}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-gold px-4 text-sm font-semibold text-[var(--gold-text)] hover:bg-gold/10 disabled:opacity-60"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Change
            </FilePickLabel>
            <FilePickLabel
              htmlFor={cameraId}
              disabled={busy || disabled}
              data-testid="retake-photo"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-gold px-4 text-sm font-semibold text-[var(--gold-text)] hover:bg-gold/10 disabled:opacity-60"
            >
              <Camera className="size-4" aria-hidden="true" />
              Retake
            </FilePickLabel>
            {local && !busy && error && (
              <FilePickLabel
                htmlFor={galleryId}
                disabled={disabled}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60"
              >
                <ImagePlus className="size-4" aria-hidden="true" />
                Try another photo
              </FilePickLabel>
            )}
            <button
              type="button"
              disabled={busy || disabled}
              onClick={remove}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line px-4 text-sm font-semibold text-paper hover:border-gold disabled:opacity-60"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Remove
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); void pick(e.dataTransfer.files?.[0]); }}
          className={
            "flex flex-wrap items-center gap-3 rounded-2xl border-2 border-dashed p-3 transition " +
            (drag ? "border-gold bg-gold/10" : "border-line")
          }
        >
          <div className="flex items-center gap-2" role="group" aria-labelledby={id + "-label"}>
            <FilePickLabel
              htmlFor={galleryId}
              disabled={disabled || busy}
              data-testid="choose-photo"
              className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full bg-action px-4 text-sm font-semibold text-action-fg shadow-sm hover:bg-action-hover disabled:opacity-60 sm:px-5"
            >
              <ImagePlus className="size-5 shrink-0" aria-hidden="true" />
              {CHOOSE_PHOTO_LABEL}
            </FilePickLabel>
            <FilePickLabel
              htmlFor={cameraId}
              disabled={disabled || busy}
              data-testid="take-photo"
              className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full border border-gold bg-transparent px-4 text-sm font-semibold text-[var(--gold-text)] hover:bg-gold/10 disabled:opacity-60 sm:px-5"
            >
              <Camera className="size-5 shrink-0" aria-hidden="true" />
              {TAKE_PHOTO_LABEL}
            </FilePickLabel>
          </div>
          <span className="basis-full text-xs text-muted sm:basis-auto">From your gallery or files, or take a new photo. JPG, PNG, WebP or GIF.</span>
        </div>
      )}

      <input
        id={galleryId}
        type={GALLERY_INPUT_ATTRS.type}
        accept={GALLERY_INPUT_ATTRS.accept}
        className="sr-only"
        tabIndex={-1}
        disabled={disabled || busy}
        aria-label={label + ": choose a photo from your gallery or files"}
        data-testid="photo-file-input"
        onChange={(e) => void pick(takePickedFile(e.currentTarget))}
      />
      <input
        id={cameraId}
        type={CAMERA_INPUT_ATTRS.type}
        accept={CAMERA_INPUT_ATTRS.accept}
        capture={CAMERA_INPUT_ATTRS.capture}
        className="sr-only"
        tabIndex={-1}
        disabled={disabled || busy}
        aria-label={label + ": take a photo with your camera"}
        data-testid="photo-camera-input"
        onChange={(e) => void pick(takePickedFile(e.currentTarget))}
      />

      {busy && !shown && (
        <p className="text-xs text-muted" role="status" aria-live="polite">{preparing ? "Preparing photo…" : "Uploading… " + Math.round((progress || 0) * 100) + "%"}</p>
      )}
      {error && <p className="text-xs text-red-500" role="alert">{error}</p>}

      <details className="text-xs" open={isPastedLink(value) || (!!value && !imageLinkOk(value))}>
        <summary className="cursor-pointer text-muted hover:text-paper">Or paste image link</summary>
        <div className="pt-2">
          <input
            type="text"
            inputMode="url"
            value={value && (isPastedLink(value) || !imageLinkOk(value)) ? value : ""}
            disabled={disabled || busy}
            onChange={(e) => onChange(e.target.value)}
            placeholder="https://…"
            aria-label={label + " link"}
            aria-invalid={!imageLinkOk(value)}
            className="min-h-10 w-full rounded-xl border border-line bg-input px-3 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none disabled:opacity-60"
          />
          {!imageLinkOk(value) && <p className="mt-1 text-xs text-red-500">Use a full https:// link</p>}
          {value && !isPastedLink(value) && imageLinkOk(value) && (
            <p className="mt-1 text-[11px] text-muted">Using the photo you uploaded from your device.</p>
          )}
        </div>
      </details>
    </div>
  );
}

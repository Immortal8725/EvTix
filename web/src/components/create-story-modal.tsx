"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Camera, Crown, ImagePlus, Repeat, X } from "lucide-react";
import { uploadWithProgress } from "@/lib/api";
import {
  CAMERA_INPUT_ATTRS,
  CHOOSE_PHOTO_LABEL,
  GALLERY_INPUT_ATTRS,
  PHOTO_UPLOAD_PATH,
  TAKE_PHOTO_LABEL,
  photoFileProblem,
  preparePhoto,
  takePickedFile,
} from "@/lib/photo-picker";
import { FilePickLabel } from "@/components/photo-picker";
import {
  STORY_BACKGROUNDS,
  STORY_CAPTION_MAX,
  STORY_DAYS,
  createStory,
  notifyStoriesChanged,
  recurrenceLabel,
  storyBackground,
  toggleStoryDay,
  type StoryBackground,
  type StoryDay,
  type UserStory,
} from "@/lib/stories";

export const TIERS_ROUTE = "/organizer/tiers";

/**
 * Create a 24-hour Story (photo or text on an Azantix swatch). Premier Promoter (Tier 3) organisers
 * can also make it a Recurring Story; everyone else sees the upgrade card. The API enforces Tier 3.
 */
export function CreateStoryModal({
  open,
  onClose,
  onCreated,
  canRecur,
  tierKnown = true,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (story: UserStory) => void;
  /** Whether the signed-in account may create Recurring Stories (Tier 3 or admin). */
  canRecur: boolean;
  tierKnown?: boolean;
}) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [caption, setCaption] = useState("");
  const [background, setBackground] = useState<StoryBackground>("obsidian");
  const [recurring, setRecurring] = useState(false);
  const [rule, setRule] = useState<"DAILY" | "WEEKLY">("WEEKLY");
  const [days, setDays] = useState<StoryDay[]>(["FRI", "SAT", "SUN"]);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState("");
  const uid = useId();
  const galleryId = uid + "-story-gallery";
  const cameraId = uid + "-story-camera";
  const statusRef = useRef<HTMLDivElement>(null);
  const [preparing, setPreparing] = useState(false);

  useEffect(() => {
    if (!open) return;
    setImageUrl(null);
    setPreview(null);
    setCaption("");
    setBackground("obsidian");
    setRecurring(false);
    setRule("WEEKLY");
    setDays(["FRI", "SAT", "SUN"]);
    setError("");
    setProgress(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !posting) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose, posting]);

  if (!open) return null;

  const scrollToStatus = () =>
    window.setTimeout(() => statusRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 50);

  async function onFile(file: File | undefined) {
    if (!file) return;
    const problem = photoFileProblem(file);
    if (problem) {
      setError(problem);
      scrollToStatus();
      return;
    }
    setError("");
    let objectUrl: string | null = null;
    try {
      objectUrl = URL.createObjectURL(file);
    } catch {
      objectUrl = null;
    }
    setPreview(objectUrl);
    setImageUrl(null);
    setPreparing(true);
    setUploading(true);
    setProgress(0);
    scrollToStatus();
    try {
      // Compress big phone camera shots (often 6–12 MB) under the 5 MB upload limit first.
      const ready = await preparePhoto(file);
      setPreparing(false);
      const r = await uploadWithProgress<{ url: string }>(PHOTO_UPLOAD_PATH, ready.blob, ready.name, setProgress);
      if (!r?.url) throw new Error("The photo uploaded but no link came back. Please try again.");
      setImageUrl(r.url);
    } catch (e) {
      setPreview(null);
      setError(e instanceof Error ? e.message : "Could not upload that photo.");
      scrollToStatus();
    } finally {
      setPreparing(false);
      setUploading(false);
    }
  }

  const hasContent = !!imageUrl || caption.trim().length > 0;
  const scheduleOk = !recurring || rule === "DAILY" || days.length > 0;
  const bg = storyBackground(background);

  async function post() {
    if (!hasContent || !scheduleOk || uploading) return;
    setPosting(true);
    setError("");
    try {
      const story = await createStory({
        imageUrl,
        caption: caption.trim() || null,
        backgroundStyle: imageUrl ? null : background,
        recurrenceRule: recurring && canRecur ? rule : "NONE",
        recurrenceDays: recurring && canRecur && rule === "WEEKLY" ? days : undefined,
      });
      notifyStoriesChanged();
      onCreated?.(story);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not post your story right now.");
    } finally {
      setPosting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create a story"
      data-testid="create-story-modal"
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={() => !posting && onClose()}
    >
      <div
        className="max-h-[94dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-line bg-[var(--card-bg)] p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-paper">Create story</h2>
            <p className="text-xs text-muted">Visible for 24 hours on the Home stories strip</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex size-9 items-center justify-center rounded-full text-muted hover:bg-[var(--surface)] hover:text-paper"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        {/* Preview */}
        <div ref={statusRef} className="mt-4 flex justify-center">
          <div
            className="relative flex aspect-[9/14] w-32 items-center justify-center overflow-hidden rounded-2xl border border-gold/40"
            style={imageUrl || preview ? { background: "#121212" } : { background: bg.css }}
            data-testid="story-preview"
          >
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Story photo preview" className="size-full object-cover" />
            ) : null}
            {!preview && (
              <p className="px-3 text-center text-sm font-semibold leading-snug" style={{ color: bg.fg }}>
                {caption.trim() || "Your story"}
              </p>
            )}
            {preview && caption.trim() && (
              <p className="absolute inset-x-2 bottom-3 rounded-lg bg-black/60 px-2 py-1 text-center text-xs font-semibold text-[#F5F2EB]">
                {caption.trim()}
              </p>
            )}
            {uploading && (
              <span className="absolute inset-x-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-center text-[11px] text-[#F5F2EB]" role="status" aria-live="polite">
                {preparing ? "Preparing photo…" : "Uploading " + Math.round(progress * 100) + "%"}
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <input
            id={galleryId}
            {...GALLERY_INPUT_ATTRS}
            className="sr-only"
            tabIndex={-1}
            disabled={uploading}
            aria-label="Choose a story photo from your gallery or files"
            data-testid="story-gallery-input"
            onChange={(e) => void onFile(takePickedFile(e.currentTarget))}
          />
          <input
            id={cameraId}
            {...CAMERA_INPUT_ATTRS}
            className="sr-only"
            tabIndex={-1}
            disabled={uploading}
            aria-label="Take a story photo with your camera"
            data-testid="story-camera-input"
            onChange={(e) => void onFile(takePickedFile(e.currentTarget))}
          />
          <FilePickLabel
            htmlFor={galleryId}
            disabled={uploading}
            data-testid="story-choose-photo"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-gold/60 px-3 text-sm font-semibold text-[var(--gold-text)] hover:bg-gold/10"
          >
            <ImagePlus className="size-4" aria-hidden="true" />
            {preview ? "Change photo" : CHOOSE_PHOTO_LABEL}
          </FilePickLabel>
          <FilePickLabel
            htmlFor={cameraId}
            disabled={uploading}
            data-testid="story-take-photo"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-gold/60 px-3 text-sm font-semibold text-[var(--gold-text)] hover:bg-gold/10"
          >
            <Camera className="size-4" aria-hidden="true" />
            {TAKE_PHOTO_LABEL}
          </FilePickLabel>
          {preview && (
            <button
              type="button"
              onClick={() => {
                setPreview(null);
                setImageUrl(null);
              }}
              className="inline-flex min-h-10 items-center rounded-full px-3 text-sm font-semibold text-muted hover:text-paper"
            >
              Remove
            </button>
          )}
        </div>

        {!preview && (
          <div className="mt-3 flex items-center gap-2" role="radiogroup" aria-label="Story background">
            {STORY_BACKGROUNDS.map((b) => (
              <button
                key={b.key}
                type="button"
                role="radio"
                aria-checked={background === b.key}
                aria-label={b.label + " background"}
                onClick={() => setBackground(b.key)}
                className={
                  "size-9 rounded-full border-2 transition-transform " +
                  (background === b.key ? "scale-110 border-gold" : "border-line")
                }
                style={{ background: b.css }}
              />
            ))}
          </div>
        )}

        <div className="mt-3 rounded-2xl border border-line bg-[var(--surface)] p-3">
          <label className="sr-only" htmlFor="story-caption">
            Story caption
          </label>
          <textarea
            id="story-caption"
            value={caption}
            onChange={(e) => setCaption(e.target.value.slice(0, STORY_CAPTION_MAX))}
            rows={2}
            maxLength={STORY_CAPTION_MAX}
            placeholder="Add a caption…"
            className="w-full resize-none bg-transparent text-sm text-paper placeholder:text-muted focus:outline-none"
          />
          <div className="text-right text-[11px] text-muted">
            {caption.length}/{STORY_CAPTION_MAX}
          </div>
        </div>

        {/* Recurring Story */}
        <section className="mt-4 rounded-2xl border border-gold/40 bg-[var(--surface)] p-3" aria-label="Recurring Story" data-testid="recurring-story-section">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <Repeat className="mt-0.5 size-4 shrink-0 text-[var(--gold-text)]" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-paper">Recurring Story</p>
                <p className="text-xs text-muted">Auto-republish daily or weekly on the Home strip</p>
              </div>
            </div>
            {canRecur ? (
              <button
                type="button"
                role="switch"
                aria-checked={recurring}
                aria-label="Make this a recurring story"
                onClick={() => setRecurring((v) => !v)}
                className={
                  "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors " +
                  (recurring ? "border-[#10B981] bg-[#059669]" : "border-line bg-[var(--card-bg)]")
                }
              >
                <span
                  className={
                    "inline-block size-5 rounded-full bg-[#F5F2EB] transition-transform " + (recurring ? "translate-x-6" : "translate-x-1")
                  }
                />
              </button>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gold bg-gold/10 px-2 py-0.5 text-[11px] font-bold text-[var(--gold-text)]">
                <Crown className="size-3" aria-hidden="true" /> Premier Promoter · R899/mo
              </span>
            )}
          </div>

          {canRecur && recurring && (
            <div className="mt-3 space-y-3" data-testid="recurring-schedule">
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Repeat">
                {(["DAILY", "WEEKLY"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={rule === r}
                    onClick={() => setRule(r)}
                    className={
                      "inline-flex min-h-10 items-center justify-center rounded-xl border text-sm font-semibold transition-colors " +
                      (rule === r
                        ? "border-[#10B981] bg-[#059669] text-[#F5F2EB] hover:bg-[#10B981]"
                        : "border-line text-paper hover:border-gold")
                    }
                  >
                    {r === "DAILY" ? "Daily" : "Weekly"}
                  </button>
                ))}
              </div>
              {rule === "WEEKLY" && (
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Repeat days">
                  {STORY_DAYS.map((d) => {
                    const on = days.includes(d.code);
                    return (
                      <button
                        key={d.code}
                        type="button"
                        aria-pressed={on}
                        aria-label={d.label}
                        onClick={() => setDays((prev) => toggleStoryDay(prev, d.code))}
                        className={
                          "inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border px-2 text-xs font-semibold transition-colors " +
                          (on ? "border-[#10B981] bg-[#059669] text-[#F5F2EB]" : "border-line text-muted hover:border-gold")
                        }
                      >
                        {d.short}
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="text-xs font-semibold text-[var(--gold-text)]">
                {rule === "DAILY" ? "Repeats daily" : recurrenceLabel("WEEKLY", days) || "Choose at least one day"}
                <span className="font-normal text-muted"> · South African time</span>
              </p>
            </div>
          )}

          {!canRecur && tierKnown && (
            <div className="mt-3 rounded-xl border border-[#C5A880]/50 bg-[var(--card-bg)] p-3" data-testid="recurring-locked">
              <p className="text-xs text-paper">
                Recurring Stories auto-republish daily or weekly, perfect for Sunday services, weekly lounges and run clubs.
                Exclusive to <span className="font-semibold text-[#C5A880]">Premier Promoter</span> organisers.
              </p>
              <Link
                href={TIERS_ROUTE}
                className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--action)] px-4 text-sm font-bold text-[var(--action-fg)] hover:bg-[var(--action-hover)]"
              >
                <Crown className="size-4" aria-hidden="true" /> Upgrade to Premier Promoter
              </Link>
            </div>
          )}
        </section>

        {error && (
          <p className="mt-3 text-xs font-medium text-rose-400" role="alert">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={post}
          disabled={!hasContent || !scheduleOk || uploading || posting}
          className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-[var(--action)] text-sm font-bold text-[var(--action-fg)] transition-colors hover:bg-[var(--action-hover)] disabled:opacity-50"
        >
          {posting ? "Posting…" : recurring && canRecur ? "Post Recurring Story" : "Post Story"}
        </button>
      </div>
    </div>
  );
}

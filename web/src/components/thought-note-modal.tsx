"use client";

import { useEffect, useState } from "react";
import { Sparkles, Trash2, X } from "lucide-react";
import { MAX_THOUGHT_NOTE, updateThoughtNote } from "@/lib/social-suite";

/**
 * Lightweight 24-hour thought note modal shared by Profile ("Drop a thought...")
 * and Messages ("Post a note..."). Styled in the Azantix identity for dark and light mode.
 */
export function ThoughtNoteModal({
  open,
  initialNote,
  onClose,
  onSaved,
  previewOnly = false,
}: {
  open: boolean;
  initialNote?: string | null;
  onClose: () => void;
  onSaved: (note: string | null, updatedAt: string | null) => void;
  previewOnly?: boolean;
}) {
  const [value, setValue] = useState(initialNote || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setValue(initialNote || "");
      setError("");
    }
  }, [open, initialNote]);

  if (!open) return null;

  const trimmed = value.trim();
  const remaining = MAX_THOUGHT_NOTE - value.length;

  async function submit(nextNote: string) {
    if (previewOnly) {
      onSaved(nextNote.trim() || null, nextNote.trim() ? new Date().toISOString() : null);
      onClose();
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await updateThoughtNote(nextNote);
      onSaved(res.thoughtNote ?? null, res.thoughtUpdatedAt ?? null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your note right now.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share a 24-hour note"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-line bg-[var(--card-bg)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex size-8 items-center justify-center rounded-full bg-gold/15 text-[var(--gold-text)]">
              <Sparkles className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-paper">Drop a thought</h2>
              <p className="text-xs text-muted">Visible for 24 hours on your profile and Messages</p>
            </div>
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

        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(trimmed);
          }}
        >
          <div className="focus-shell rounded-2xl border border-line bg-[var(--surface)] p-3">
            <textarea
              value={value}
              onChange={(e) => setValue(e.target.value.slice(0, MAX_THOUGHT_NOTE))}
              rows={2}
              maxLength={MAX_THOUGHT_NOTE}
              placeholder="What's the plan tonight? e.g. Pretoria rooftop at 7pm…"
              className="w-full resize-none bg-transparent text-sm text-paper placeholder:text-muted focus:outline-none"
              autoFocus
            />
            <div className="mt-1 flex items-center justify-between text-[11px] text-muted">
              <span>Disappears automatically after 24h</span>
              <span className={remaining <= 10 ? "font-semibold text-[var(--gold-text)]" : ""}>
                {value.length}/{MAX_THOUGHT_NOTE}
              </span>
            </div>
          </div>

          {error && <p className="text-xs font-medium text-rose-400">{error}</p>}

          <div className="flex items-center justify-between gap-2 pt-1">
            {initialNote ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => submit("")}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-xs font-semibold text-muted hover:border-rose-400/60 hover:text-rose-400 disabled:opacity-50"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                Clear note
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-10 items-center rounded-xl border border-line px-4 text-sm font-semibold text-paper hover:border-gold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !trimmed}
                className="inline-flex min-h-10 items-center rounded-xl bg-action px-5 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-50"
              >
                {saving ? "Saving…" : "Share"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

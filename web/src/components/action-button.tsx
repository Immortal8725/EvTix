"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui";
import { buttonOutcome, OUTCOME_HOLD_MS, type Outcome, type OutcomeInput, vibrationPattern } from "@/lib/action-outcome";

// Fixed colours that read well on both the dark and light themes (white or ink text, 4.5:1 or better).
const TONE = {
  ok: "bg-[#1E6B3A] text-white",
  warn: "bg-[#F2C94C] text-[#1a1020]",
  bad: "bg-[#B42318] text-white",
} as const;

const BASE = {
  gold: "bg-action text-action-fg hover:bg-action-hover",
  ember: "bg-ember text-ink hover:bg-ember-hover",
  paper: "bg-paper text-ink hover:bg-white",
  ghost: "bg-transparent border border-line text-paper hover:border-gold",
} as const;

/**
 * A check or admit button that shows its own outcome. While run() is waiting it reads "Checking…" with a spinner
 * and cannot be pressed again. Then it turns green, red or amber for about 3 seconds (or until resetKey changes)
 * and buzzes on phones that support it. run() returns the API result, a ready { tone, label }, or null to skip.
 */
export function ActionButton({
  label,
  run,
  resetKey,
  onDone,
  variant = "gold",
  busyLabel = "Checking…",
  className,
  disabled,
}: {
  label: React.ReactNode;
  run: () => Promise<OutcomeInput | Outcome>;
  resetKey?: unknown;
  onDone?: (o: Outcome) => void;
  variant?: keyof typeof BASE;
  busyLabel?: string;
  className?: string;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Outcome | null>(null);
  const lock = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    clearTimeout(timer.current);
    setOut(null);
  }, [resetKey]);

  async function press() {
    if (lock.current || disabled) return;
    lock.current = true;
    clearTimeout(timer.current);
    setOut(null);
    setBusy(true);
    let o: Outcome | null = null;
    try {
      const r = await run();
      if (r) o = "label" in r && typeof r.label === "string" ? (r as Outcome) : buttonOutcome(r as OutcomeInput);
    } catch (e) {
      o = buttonOutcome({ severity: "red", message: (e as Error)?.message });
    }
    setBusy(false);
    lock.current = false;
    if (!o) return;
    try {
      navigator.vibrate?.(vibrationPattern(o.tone));
    } catch {
      /* no vibration */
    }
    setOut(o);
    onDone?.(o);
    timer.current = setTimeout(() => setOut(null), OUTCOME_HOLD_MS);
  }

  return (
    <button
      type="button"
      onClick={press}
      disabled={busy || disabled}
      aria-busy={busy}
      aria-live="polite"
      data-tone={out?.tone || (busy ? "busy" : "idle")}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed",
        out ? TONE[out.tone] : BASE[variant],
        busy && "scale-[0.97] opacity-90",
        disabled && !busy && "opacity-50",
        className,
      )}
    >
      {busy && <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      <span>{busy ? busyLabel : out ? out.label : label}</span>
    </button>
  );
}

"use client";

/** Shared loading and error states so no screen is ever blank or stuck. */

export function Skeleton({ lines = 3, label = "Loading" }: { lines?: number; label?: string }) {
  return (
    <div role="status" aria-live="polite" aria-label={label} className="card space-y-3 p-5">
      <div className="h-6 w-2/3 animate-pulse rounded bg-paper/10" />
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="h-4 animate-pulse rounded bg-paper/10" style={{ width: `${90 - i * 12}%` }} />
      ))}
      <span className="sr-only">{label}…</span>
    </div>
  );
}

export function LoadError({ message, onRetry, title = "Something went wrong" }: { message?: string; onRetry?: () => void; title?: string }) {
  return (
    <div role="alert" className="card space-y-3 p-6 text-center">
      <p className="font-display text-2xl">{title}</p>
      <p className="text-paper/75">{message || "We couldn't load this. Check your signal and try again."}</p>
      <button
        type="button"
        onClick={() => (onRetry ? onRetry() : location.reload())}
        className="rounded-full bg-action px-5 py-2 font-semibold text-action-fg"
      >
        Try again
      </button>
    </div>
  );
}

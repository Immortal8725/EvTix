/**
 * Admin-controlled Verified badge (V85). A subtle Rich Gold check shown only when an Azantix admin
 * has verified the Restaurant, Shop, Service, Church or Organiser. Renders nothing otherwise.
 */
export function VerifiedBadge({
  verified,
  label = "Verified",
  showLabel = true,
  className = "",
}: {
  verified?: boolean | null;
  /** Accessible name, e.g. "Verified organiser". */
  label?: string;
  showLabel?: boolean;
  className?: string;
}) {
  if (verified !== true) return null;
  return (
    <span
      data-testid="verified-badge"
      title={label}
      className={
        "inline-flex shrink-0 items-center gap-1 align-middle text-[11px] font-semibold leading-none text-[var(--gold-text)] " +
        className
      }
    >
      <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true">
        <path
          fill="#C5A880"
          d="M12 1.8l2.35 1.75 2.92-.2 1.08 2.72 2.4 1.68-.86 2.8.86 2.8-2.4 1.68-1.08 2.72-2.92-.2L12 22.2l-2.35-1.75-2.92.2-1.08-2.72-2.4-1.68.86-2.8-.86-2.8 2.4-1.68 1.08-2.72 2.92.2z"
        />
        <path d="M8.2 12.2l2.5 2.5 5.1-5.2" fill="none" stroke="#121212" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {showLabel ? <span>{label}</span> : <span className="sr-only">{label}</span>}
    </span>
  );
}

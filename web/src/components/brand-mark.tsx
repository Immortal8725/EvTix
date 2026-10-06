import { useId } from "react";

/** Metallic AX monogram: an open chevron A fused with an X. Flat mode is one gold for 48px. */
export function AxMark({ className, flat = false, title }: { className?: string; flat?: boolean; title?: string }) {
  const uid = useId().replace(/:/g, "");
  const labelled = Boolean(title);
  return (
    <svg
      viewBox="0 0 128 128"
      className={className}
      role={labelled ? "img" : "presentation"}
      aria-hidden={labelled ? undefined : true}
      aria-label={title}
    >
      {flat ? (
        <g fill="none" stroke="#D4AF37" strokeLinecap="butt" strokeLinejoin="miter" strokeMiterlimit={2.4}>
          <path d="M20 110 L52 16 L84 110" strokeWidth="16" />
          <path d="M114 30 L72 110" strokeWidth="14.5" />
          <path d="M70 32 L114 110" strokeWidth="14.5" />
        </g>
      ) : (
        <>
          <defs>
            <linearGradient id={`${uid}-metal`} x1="16" y1="12" x2="118" y2="118" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#FFF8EC" />
              <stop offset="0.16" stopColor="#F4E7C8" />
              <stop offset="0.38" stopColor="#E8D3A8" />
              <stop offset="0.58" stopColor="#D4AF37" />
              <stop offset="0.78" stopColor="#C9A227" />
              <stop offset="1" stopColor="#8C6418" />
            </linearGradient>
            <linearGradient id={`${uid}-rose`} x1="78" y1="24" x2="120" y2="116" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#FBE8CF" />
              <stop offset="0.42" stopColor="#E4B183" />
              <stop offset="1" stopColor="#A56B34" />
            </linearGradient>
            <linearGradient id={`${uid}-spec`} x1="0" y1="0" x2="0.15" y2="1">
              <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.9" />
              <stop offset="0.22" stopColor="#FFFFFF" stopOpacity="0.28" />
              <stop offset="0.48" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
            <mask id={`${uid}-mask`} maskUnits="userSpaceOnUse">
              <rect width="128" height="128" fill="black" />
              <g fill="none" stroke="white" strokeLinecap="butt" strokeLinejoin="miter" strokeMiterlimit={2.4}>
                <path d="M20 110 L52 16 L84 110" strokeWidth="15" />
                <path d="M70 32 L114 110" strokeWidth="13.5" />
                <path d="M114 30 L72 110" strokeWidth="13.5" />
              </g>
            </mask>
          </defs>
          <g fill="none" strokeLinecap="butt" strokeLinejoin="miter" strokeMiterlimit={2.4}>
            <g stroke="#5C3E12" strokeOpacity="0.55" transform="translate(1.4,1.8)">
              <path d="M20 110 L52 16 L84 110" strokeWidth="15" />
              <path d="M70 32 L114 110" strokeWidth="13.5" />
              <path d="M114 30 L72 110" strokeWidth="13.5" />
            </g>
            <path d="M20 110 L52 16 L84 110" stroke={`url(#${uid}-metal)`} strokeWidth="15" />
            <path d="M114 30 L72 110" stroke={`url(#${uid}-metal)`} strokeWidth="13.5" />
            <path d="M70 32 L114 110" stroke={`url(#${uid}-rose)`} strokeWidth="13.5" />
          </g>
          <g mask={`url(#${uid}-mask)`}>
            <rect width="128" height="128" fill={`url(#${uid}-spec)`} />
          </g>
        </>
      )}
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return <span className={`font-display font-bold tracking-[0.22em] ${className || ""}`}>AZANTIX</span>;
}

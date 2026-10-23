"use client";

import { useState } from "react";

/** Event banner with a branded fallback when there is no image or it fails to load. */
export function Banner({ src, title, className = "h-72" }: { src?: string; title: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <div
        role="img"
        aria-label={`${title} banner`}
        className={`${className} flex w-full items-center justify-center bg-gradient-to-br from-gold/30 via-card to-moss/30`}
      >
        <span className="px-4 text-center font-display text-3xl text-paper/80">{title}</span>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={`${title} banner`} onError={() => setBroken(true)} className={`${className} w-full object-cover`} />
  );
}

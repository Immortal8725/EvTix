"use client";

import Image from "next/image";
import { useState } from "react";
import { canOptimise } from "@/lib/hero";
import { placeholderAlt, placeholderInitials, placeholderTint } from "@/lib/placeholder";

type Size = "hero" | "card" | "thumb";

/**
 * Branded stand-in for an event or ticket with no photo (or a photo that fails to load).
 * Azantix palette: lavender on dark, near-black on grey in light, with an ember spark.
 * Tint and initials come from the title, so each event looks the same everywhere.
 */
export function Placeholder({ title, className = "h-72", size = "card" }: { title: string; className?: string; size?: Size }) {
  const tint = placeholderTint(title);
  const initials = placeholderInitials(title);
  const big = size === "hero" ? "text-8xl" : size === "thumb" ? "text-xl" : "text-6xl";
  return (
    <div
      role="img"
      aria-label={placeholderAlt(title)}
      data-testid="event-placeholder"
      data-tint={tint}
      className={`${className} az-ph ph-${tint} relative flex w-full items-center justify-center overflow-hidden`}
    >
      <span aria-hidden="true" className="az-ph-ring" />
      <span aria-hidden="true" className={`relative font-display ${big} leading-none tracking-tight az-ph-initials`}>
        {initials}
      </span>
      {size !== "thumb" && (
        <span aria-hidden="true" className="absolute bottom-3 right-4 font-display text-base az-ph-mark">
          Azantix<span className="az-ph-spark">.</span>
        </span>
      )}
    </div>
  );
}

/**
 * Event banner: the photo when there is one, otherwise the branded placeholder.
 * The hero (event page) is the largest thing on screen, so it goes through the image optimiser and is preloaded.
 * Cards are plain lazy images: a list can hold hundreds, and only the ones scrolled into view should download.
 */
export function Banner({ src, title, className = "h-72", size = "card", fit = "cover" }: { src?: string; title: string; className?: string; size?: Size; fit?: "cover" | "contain" }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) return <Placeholder title={title} className={className} size={size} />;
  const alt = `Poster for ${title}`;
  const fitClass = fit === "contain" ? "object-contain" : "object-cover";
  const cls = `${className} w-full ${fitClass}`;
  if (size === "hero" && canOptimise(src)) {
    return (
      <div className={`${className} relative w-full overflow-hidden`}>
        <Image src={src} alt={alt} fill sizes="(min-width: 1024px) 760px, 100vw" className={fitClass} preload fetchPriority="high" onError={() => setBroken(true)} />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading={size === "hero" ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={size === "hero" ? "high" : undefined}
      onError={() => setBroken(true)}
      className={cls}
    />
  );
}

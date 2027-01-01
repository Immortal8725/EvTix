"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Feed video: muted autoplay while it is on screen (like Facebook), paused when it scrolls away.
 * If the post has no stored poster, a frame is captured in the browser and used as the poster.
 * Tapping the video hands control to the viewer (native controls, sound stays as they set it).
 */
export function FeedVideo({ src, label, className }: { src: string; label: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [poster, setPoster] = useState<string | undefined>(undefined);
  const userControlled = useRef(false);

  useEffect(() => {
    const v = ref.current;
    if (!v || typeof IntersectionObserver === "undefined") return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (userControlled.current) continue;
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6 && !reduce) {
            v.muted = true;
            void v.play().catch(() => {});
          } else if (!entry.isIntersecting && !v.paused) {
            v.pause();
          }
        }
      },
      { threshold: [0, 0.6] },
    );
    io.observe(v);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const probe = document.createElement("video");
    probe.crossOrigin = "anonymous";
    probe.muted = true;
    probe.playsInline = true;
    probe.preload = "auto";
    const capture = () => {
      try {
        if (!probe.videoWidth || cancelled) return;
        const scale = Math.min(1, 720 / Math.max(probe.videoWidth, probe.videoHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(probe.videoWidth * scale);
        canvas.height = Math.round(probe.videoHeight * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(probe, 0, 0, canvas.width, canvas.height);
        const url = canvas.toDataURL("image/jpeg", 0.7);
        if (!cancelled) setPoster(url);
      } catch {
        // Cross-origin or undecodable (e.g. HEVC on some browsers): keep the plain first frame.
      }
    };
    probe.onloadeddata = () => {
      if (probe.currentTime < 0.1 && Number.isFinite(probe.duration) && probe.duration > 0.5) {
        probe.onseeked = capture;
        try {
          probe.currentTime = 0.3;
        } catch {
          capture();
        }
      } else capture();
    };
    probe.src = src;
    return () => {
      cancelled = true;
      probe.removeAttribute("src");
    };
  }, [src]);

  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      controls
      playsInline
      muted
      preload="metadata"
      aria-label={label}
      data-testid="post-video"
      onPointerDown={() => {
        userControlled.current = true;
      }}
      className={className}
    />
  );
}

"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUp } from "lucide-react";
import { showChrome } from "@/lib/use-auto-hide-chrome";

/** Appears only after the visitor scrolls past the first pass through a discovery feed. */
export function BackToTop({ sentinel, firstRepeat }: { sentinel: HTMLElement | null; firstRepeat: number }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!sentinel) return;
    let marker: Element | null = null;
    const find = (): Element | null => {
      const parent = sentinel.parentElement;
      if (!parent) return null;
      const marked = parent.querySelector(":scope > [data-infinite-loop-start]");
      if (marked) return marked;
      let prev = sentinel.previousElementSibling;
      while (prev) {
        if (prev.matches("[data-infinite-loop-start]")) return prev;
        const nested = prev.querySelector("[data-infinite-loop-start]");
        if (nested) return nested;
        prev = prev.previousElementSibling;
      }
      return parent.children[firstRepeat] ?? null;
    };
    const update = () => {
      if (!marker || !marker.isConnected) marker = find();
      setVisible(Boolean(marker && marker.getBoundingClientRect().top <= window.innerHeight / 2 && window.scrollY > 0));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      setVisible(false);
    };
  }, [sentinel, firstRepeat]);

  if (!visible || typeof document === "undefined") return null;
  return createPortal(
    <button
      type="button"
      data-testid="back-to-top"
      onClick={() => {
          showChrome();
          window.scrollTo({ top: 0, behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        }}
      className="az-back-to-top fixed right-4 z-30 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#C5A880] px-4 text-sm font-semibold text-[#121212] shadow-lg hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C5A880]"
      style={{ bottom: "calc(5rem + env(safe-area-inset-bottom))" }}
    >
      <ArrowUp className="size-4" aria-hidden="true" />
      Back to top
    </button>,
    document.body,
  );
}

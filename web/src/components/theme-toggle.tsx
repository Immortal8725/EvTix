"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

import { modeStorageKey, type Mode } from "@/lib/theme";

/** One switch between the dark and light palettes of the Azantix identity. */
export function ModeSwitch() {
  const [mode, setMode] = useState<Mode>("dark");

  useEffect(() => {
    function restore() {
      let saved: string | null = null;
      try { saved = localStorage.getItem(modeStorageKey); } catch { /* storage blocked */ }
      const next: Mode = saved === "light" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      setMode(next);
    }
    restore();
    const sync = (e: StorageEvent) => { if (e.key === modeStorageKey || e.key === null) restore(); };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function flip() {
    const next: Mode = mode === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    setMode(next);
    try { localStorage.setItem(modeStorageKey, next); } catch { /* keep the page usable */ }
  }

  const label = mode === "dark" ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button
      type="button"
      onClick={flip}
      aria-label={label}
      title={label}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-paper hover:bg-input"
    >
      {mode === "dark" ? <Sun className="size-5" aria-hidden="true" /> : <Moon className="size-5" aria-hidden="true" />}
    </button>
  );
}

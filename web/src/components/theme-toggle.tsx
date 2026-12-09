"use client";

import { useEffect, useState } from "react";

import { themeStorageKey, type Choice } from "@/lib/theme";
const order: Choice[] = ["system", "light", "dark"];
const label: Record<Choice, string> = { system: "Theme", light: "Light", dark: "Dark" };

/** Applies a saved choice. "system" removes data-theme so prefers-color-scheme decides. */
export function applyTheme(choice: Choice) {
  const root = document.documentElement;
  if (choice === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice);
}

export function ThemeToggle() {
  const [choice, setChoice] = useState<Choice>("system");

  useEffect(() => {
    function restore() {
      let saved: string | null = null;
      try { saved = localStorage.getItem(themeStorageKey); } catch { return; }
      const restored = saved === "light" || saved === "dark" ? saved : "system";
      applyTheme(restored);
      setChoice(restored);
    }
    restore();
    const sync = (e: StorageEvent) => { if (e.key === themeStorageKey || e.key === null) restore(); };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function next() {
    const n = order[(order.indexOf(choice) + 1) % order.length];
    setChoice(n);
    applyTheme(n);
    try {
      if (n === "system") localStorage.removeItem(themeStorageKey);
      else localStorage.setItem(themeStorageKey, n);
    } catch { /* Keep the current page usable when browser storage is blocked. */ }
  }

  return (
    <button
      type="button"
      onClick={next}
      className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-line px-2.5 text-sm font-medium text-paper hover:border-gold sm:px-3"
      aria-label={`Theme: ${choice === "system" ? "same as device" : label[choice]}. Change theme`}
      title="Theme: device, light or dark"
    >
      {label[choice]}
    </button>
  );
}

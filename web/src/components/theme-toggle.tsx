"use client";

import { useEffect, useState } from "react";

type Choice = "system" | "light" | "dark";
const order: Choice[] = ["system", "light", "dark"];
const label: Record<Choice, string> = { system: "Theme", light: "Light", dark: "Dark" };

/** Applies a saved choice. "system" removes data-theme so prefers-color-scheme decides. */
export function applyTheme(choice: Choice) {
  const root = document.documentElement;
  if (choice === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice);
}

/** Runs before first paint (inlined in the layout) so a saved choice never flashes. */
export const themeBootScript =
  "try{var t=localStorage.getItem('azantix-theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}";

export function ThemeToggle() {
  const [choice, setChoice] = useState<Choice>("system");

  useEffect(() => {
    const saved = localStorage.getItem("azantix-theme");
    if (saved === "light" || saved === "dark") setChoice(saved);
  }, []);

  function next() {
    const n = order[(order.indexOf(choice) + 1) % order.length];
    setChoice(n);
    if (n === "system") localStorage.removeItem("azantix-theme");
    else localStorage.setItem("azantix-theme", n);
    applyTheme(n);
  }

  return (
    <button
      type="button"
      onClick={next}
      className="rounded-full border border-line px-3 py-1.5 text-sm text-muted hover:border-gold"
      aria-label={`Theme: ${choice === "system" ? "same as device" : label[choice]}. Change theme`}
      title="Theme: device, light or dark"
    >
      {label[choice]}
    </button>
  );
}

// Azantix gate palettes: Obsidian / Charcoal / Cream with Rich Gold branding and Deep Emerald actions,
// matching the apps, plus a high-contrast "sunlight" mode for outdoor gates.
const dark = {
  name: "dark",
  bg: "#121212",
  card: "#1E1E1E",
  text: "#F5F2EB",
  muted: "#A3A098",
  accent: "#C5A880",
  onAccent: "#121212",
  // Engagement actions (primary buttons, "Scan next"): Deep Emerald with Obsidian labels.
  action: "#059669",
  actionHover: "#10B981",
  onAction: "#121212",
  line: "#3A3833",
  input: "#262626",
  ok: "#7FD49B",
  warn: "#F2C94C",
  bad: "#FF8A80",
  onTone: "#0E0A12",
  borderWidth: 1,
  scale: 1,
};

const light = {
  name: "light",
  bg: "#ECEEEB",
  card: "#F5F5F5",
  text: "#1F261D",
  muted: "#4A5247",
  accent: "#242C21",
  onAccent: "#F5F5F5",
  action: "#242C21",
  onAction: "#F5F5F5",
  line: "#7F867C",
  input: "#F5F5F5",
  ok: "#1E6B3A",
  warn: "#8A5A00",
  bad: "#B42318",
  onTone: "#FFFFFF",
  borderWidth: 1,
  scale: 1,
};

// Pure black on white, thick borders, bigger type. Readable in direct sun.
const sunlight = {
  name: "sunlight",
  bg: "#FFFFFF",
  card: "#FFFFFF",
  text: "#000000",
  muted: "#000000",
  accent: "#000000",
  onAccent: "#FFFFFF",
  action: "#000000",
  onAction: "#FFFFFF",
  line: "#000000",
  input: "#FFFFFF",
  ok: "#006B2D",
  warn: "#7A4A00",
  bad: "#B00020",
  onTone: "#FFFFFF",
  borderWidth: 3,
  scale: 1.2,
};

export const PALETTES = { dark, light, sunlight };

export function palette(mode) {
  return PALETTES[mode] || dark;
}

export function modeLabel(mode) {
  return { dark: "Dark", light: "Light", sunlight: "Sunlight" }[mode] || "Dark";
}

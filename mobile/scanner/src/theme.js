// Azantix gate palettes: lavender/grey to match the apps, plus a high-contrast "sunlight" mode for outdoor gates.
const dark = {
  name: "dark",
  bg: "#0E0A12",
  card: "#151018",
  text: "#F2EAFB",
  muted: "#C9B9D8",
  accent: "#DAC2F0",
  onAccent: "#0E0A12",
  line: "#6E5C80",
  input: "#271D30",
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

export const THEME_KEY = "azantix.theme";
export const USER_KEY = "vula.user";

export type ThemeId = "gold" | "navy";

export function canonicalTheme(value: unknown): ThemeId {
  return value === "navy" ? "navy" : "gold";
}

type ThemeStorage = {
  getItem(key: string): string | null;
};

/** Paint source. The explicit choice wins, then the saved profile, then gold. */
export function readStoredTheme(storage: ThemeStorage): ThemeId {
  const direct = storage.getItem(THEME_KEY);
  if (direct === "navy" || direct === "gold") return direct;
  const raw = storage.getItem(USER_KEY);
  if (!raw) return "gold";
  try {
    const theme = JSON.parse(raw).theme;
    if (theme === "navy" || theme === "gold") return theme;
  } catch {
    return "gold";
  }
  return "gold";
}

export const themeBoot = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t!=="gold"&&t!=="navy"){var raw=localStorage.getItem("${USER_KEY}");if(raw){var theme=JSON.parse(raw).theme;if(theme==="gold"||theme==="navy")t=theme;}}if(t==="navy"||t==="gold")document.documentElement.setAttribute("data-theme",t);}catch(e){}})();`;

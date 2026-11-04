"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { isLocale, LOCALE_NAMES, LOCALES, MACHINE_DRAFTED, translate, type Key, type Locale } from "./messages";

export const LANG_KEY = "azantix_lang";
type Ctx = { locale: Locale; setLocale: (l: Locale) => void; t: (k: Key) => string };
const LangCtx = createContext<Ctx>({ locale: "en", setLocale: () => {}, t: (k) => translate("en", k) });

// The page renders in English first, then switches to the saved language. Pages stay static and cacheable.
export function LangProvider({ children }: { children: ReactNode }) {
  const [locale, set] = useState<Locale>("en");
  useEffect(() => {
    const saved = localStorage.getItem(LANG_KEY);
    if (isLocale(saved)) set(saved);
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale === "en" ? "en-ZA" : `${locale}-ZA`;
  }, [locale]);
  const setLocale = useCallback((l: Locale) => {
    set(l);
    localStorage.setItem(LANG_KEY, l);
    document.cookie = `${LANG_KEY}=${l}; path=/; max-age=31536000; samesite=lax`;
  }, []);
  const t = useCallback((k: Key) => translate(locale, k), [locale]);
  return <LangCtx.Provider value={{ locale, setLocale, t }}>{children}</LangCtx.Provider>;
}

export const useT = () => useContext(LangCtx);

/** For server components: <T k="event.refunds" /> */
export function T({ k }: { k: Key }) {
  return <>{useT().t(k)}</>;
}

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useT();
  return (
    <div className="flex flex-col items-center gap-1">
      <label className="flex items-center gap-2 text-xs">
        <span>{t("lang.label")}</span>
        <select
          value={locale}
          onChange={(e) => isLocale(e.target.value) && setLocale(e.target.value)}
          className="rounded-md border border-[var(--line)] bg-transparent px-2 py-1"
        >
          {LOCALES.map((l) => (
            <option key={l} value={l}>{LOCALE_NAMES[l]}</option>
          ))}
        </select>
      </label>
      {MACHINE_DRAFTED.includes(locale) && <span className="text-[11px] opacity-70">{t("lang.draft")}</span>}
    </div>
  );
}

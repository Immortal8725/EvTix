"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { CONSENT_KEY, adSlotId, adsenseClient, adsenseScriptSrc, shouldLoadAds } from "@/lib/adsense";

const CLIENT = adsenseClient(process.env.NEXT_PUBLIC_ADSENSE_CLIENT);
const DEFAULT_SLOT = adSlotId(process.env.NEXT_PUBLIC_ADSENSE_SLOT_BLOG);
const EVENT = "azx-consent";

declare global {
  interface Window { adsbygoogle?: unknown[] }
}

function readConsent(): string | null {
  try { return localStorage.getItem(CONSENT_KEY); } catch { return null; }
}

function useAdConsent() {
  const [consent, setConsent] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const sync = () => setConsent(readConsent());
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener("storage", sync); };
  }, []);
  const choose = (v: "yes" | "no") => {
    try { localStorage.setItem(CONSENT_KEY, v); } catch { /* private mode */ }
    window.dispatchEvent(new Event(EVENT));
  };
  return { consent, choose };
}

/** Put once on a blog page. Asks for ad cookies, then loads the AdSense script. Does nothing without a publisher ID. */
export function AdsConsent() {
  const path = usePathname() || "";
  const { consent, choose } = useAdConsent();
  const load = shouldLoadAds(CLIENT, consent ?? null, path);

  useEffect(() => {
    if (!load || !CLIENT || document.getElementById("azx-adsense")) return;
    const s = document.createElement("script");
    s.id = "azx-adsense";
    s.async = true;
    s.crossOrigin = "anonymous";
    s.src = adsenseScriptSrc(CLIENT);
    document.head.appendChild(s);
  }, [load]);

  if (!CLIENT || consent !== null || !shouldLoadAds(CLIENT, "yes", path)) return null;
  return (
    <div className="fixed inset-x-3 bottom-20 z-40 space-y-2 rounded-2xl border border-line bg-card p-4 text-sm shadow-lg md:bottom-4 md:left-auto md:max-w-sm" role="dialog" aria-label="Ad cookies">
      <p>Stories are free to read because of Google ads. Google uses cookies to show and measure them. Allow ad cookies?</p>
      <div className="flex gap-2">
        <button type="button" className="rounded-full bg-action px-4 py-1.5 font-semibold text-action-fg" onClick={() => choose("yes")}>Allow</button>
        <button type="button" className="rounded-full border border-line px-4 py-1.5" onClick={() => choose("no")}>No thanks</button>
      </div>
      <a href="/privacy#cookies" className="block text-xs text-muted underline">How we use cookies</a>
    </div>
  );
}

/** One clearly labelled ad unit. Shows only with a publisher ID, a slot ID, ad consent and an allowed page. */
export function AdSlot({ slot, className = "" }: { slot?: string; className?: string }) {
  const path = usePathname() || "";
  const { consent } = useAdConsent();
  const id = adSlotId(slot) ?? DEFAULT_SLOT;
  const ref = useRef<HTMLModElement>(null);
  const show = id !== null && shouldLoadAds(CLIENT, consent ?? null, path);

  useEffect(() => {
    if (!show || !ref.current || ref.current.dataset.adsbygoogleStatus) return;
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* blocked */ }
  }, [show]);

  if (!show || !CLIENT || !id) return null;
  return (
    <aside className={`my-10 rounded-2xl border border-line p-3 ${className}`} aria-label="Advertisement">
      <p className="mb-2 text-[10px] uppercase tracking-widest text-muted">Advertisement</p>
      <ins ref={ref} className="adsbygoogle block min-h-[100px]" data-ad-client={CLIENT} data-ad-slot={id} data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  );
}

/** Lets a visitor change their ad and marketing cookie choice (privacy page). */
export function CookieChoice() {
  const { consent, choose } = useAdConsent();
  if (consent === undefined) return null;
  return (
    <p className="text-sm text-paper/75">
      Your choice on this device: <strong>{consent === "yes" ? "ad cookies allowed" : consent === "no" ? "ad cookies off" : "not chosen yet"}</strong>.{" "}
      {consent === "yes" ? (
        <button type="button" className="underline hover:text-gold" onClick={() => choose("no")}>Turn ad cookies off</button>
      ) : (
        <button type="button" className="underline hover:text-gold" onClick={() => choose("yes")}>Allow ad cookies</button>
      )}
    </p>
  );
}

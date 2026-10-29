"use client";

import { useEffect, useState } from "react";
import { DATA_SAVER_KEY, dataSaverOn } from "@/lib/reach";

/** Registers the service worker once, in production only. */
export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);
  return null;
}

export function useDataSaver(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const read = () => setOn(document.documentElement.getAttribute("data-saver") === "on");
    read();
    window.addEventListener("azantix:data-saver", read);
    return () => window.removeEventListener("azantix:data-saver", read);
  }, []);
  return on;
}

export function DataSaverToggle() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const hint = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    setOn(dataSaverOn(localStorage.getItem(DATA_SAVER_KEY), hint));
  }, []);
  function flip() {
    const next = !on;
    setOn(next);
    localStorage.setItem(DATA_SAVER_KEY, next ? "on" : "off");
    if (next) document.documentElement.setAttribute("data-saver", "on");
    else document.documentElement.removeAttribute("data-saver");
    window.dispatchEvent(new Event("azantix:data-saver"));
  }
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[var(--line)] p-3">
      <span>
        <span className="block font-semibold">Data saver</span>
        <span className="block text-sm text-paper/70">No pictures or autoplay videos. Tickets and QR codes still show.</span>
      </span>
      <input type="checkbox" role="switch" checked={on} onChange={flip} aria-label="Data saver" />
    </label>
  );
}

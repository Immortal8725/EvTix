"use client";

import { useEffect, useState } from "react";

/** Friendly notice when the server is in read-only mode, instead of errors on every button. */
export function StatusBanner() {
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let stop = false;
    const load = () =>
      fetch("/api/v1/status")
        .then((r) => r.json())
        .then((s: { readOnly?: boolean; message?: string }) => !stop && setMsg(s.readOnly ? s.message || "" : ""))
        .catch(() => undefined);
    load();
    const t = setInterval(load, 60_000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, []);
  if (!msg) return null;
  return (
    <div role="status" className="bg-gold px-4 py-3 text-center text-sm font-semibold text-ink">
      {msg}
    </div>
  );
}

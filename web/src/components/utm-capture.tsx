"use client";

import { useEffect } from "react";
import { UTM_KEY, utmFrom } from "@/lib/growth";

/** Remembers where the buyer came from (first touch, this tab only) so checkout can tag the order. No cookies, no third parties. */
export function UtmCapture() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem(UTM_KEY)) return;
      const utm = utmFrom(window.location.search, document.referrer);
      if (utm) sessionStorage.setItem(UTM_KEY, JSON.stringify(utm));
    } catch {
      /* storage blocked */
    }
  }, []);
  return null;
}

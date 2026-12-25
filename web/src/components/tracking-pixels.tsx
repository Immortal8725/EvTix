"use client";
import { useEffect, useState } from "react";
import { CONSENT_KEY, safePixels, type Pixels } from "@/lib/pixels";

/** Loads the organiser's Meta pixel and Google tag for this event, only after the buyer says yes. */
export function TrackingPixels({ eventId }: { eventId: string }) {
  const [pixels, setPixels] = useState<Pixels | null>(null);
  const [consent, setConsent] = useState<string | null>(null);

  useEffect(() => {
    setConsent(localStorage.getItem(CONSENT_KEY));
    fetch(`/api/v1/events/${eventId}/pixels`).then((r) => (r.ok ? r.json() : null)).then(setPixels).catch(() => setPixels(null));
  }, [eventId]);

  const { meta, google } = safePixels(pixels, consent);
  useEffect(() => {
    if (meta && !document.getElementById("azx-meta")) {
      const s = document.createElement("script");
      s.id = "azx-meta";
      s.text = `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${meta}');fbq('track','PageView');fbq('track','ViewContent');`;
      document.head.appendChild(s);
    }
    if (google && !document.getElementById("azx-gtag")) {
      const s = document.createElement("script");
      s.id = "azx-gtag";
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${google}`;
      document.head.appendChild(s);
      const i = document.createElement("script");
      i.text = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${google}');`;
      document.head.appendChild(i);
    }
  }, [meta, google]);

  if (consent !== null || !pixels || (!pixels.metaPixelId && !pixels.googleTagId)) return null;
  return (
    <div className="card fixed inset-x-3 bottom-20 z-40 space-y-2 p-4 text-sm md:bottom-4 md:left-auto md:max-w-sm" role="dialog" aria-label="Marketing cookies">
      <p>The organiser uses Meta and Google ads cookies to measure their adverts. Allow them?</p>
      <div className="flex gap-2">
        <button className="rounded-full bg-action px-4 py-1.5 font-semibold text-action-fg" onClick={() => { localStorage.setItem(CONSENT_KEY, "yes"); setConsent("yes"); }}>Allow</button>
        <button className="rounded-full border border-white/20 px-4 py-1.5" onClick={() => { localStorage.setItem(CONSENT_KEY, "no"); setConsent("no"); }}>No thanks</button>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { downloadStory, eventBlurb, nativeShare, whatsAppHref } from "@/lib/share";
import { Button } from "@/components/ui";

export function EventShare({
  slug,
  title,
  whenLabel,
  venue,
}: {
  slug: string;
  title: string;
  whenLabel: string;
  venue: string;
}) {
  const [href, setHref] = useState(`/events/${slug}`);

  useEffect(() => {
    const origin = window.location.origin;
    const base = `${origin}/events/${slug}`;
    if (!getToken()) {
      setHref(base);
      return;
    }
    api<{ code: string }>("/api/v1/invite")
      .then((invite) => setHref(`${base}?ref=${encodeURIComponent(invite.code)}`))
      .catch(() => setHref(base));
  }, [slug]);

  const text = eventBlurb(title, whenLabel, href);

  return (
    <div className="mt-4 flex flex-wrap gap-2">
      <a className="inline-flex items-center justify-center rounded-full bg-[#25D366] px-5 py-2.5 text-sm font-semibold text-[#0B1A10]" href={whatsAppHref(text)}>
        Send on WhatsApp
      </a>
      <Button
        variant="ghost"
        onClick={() => {
          nativeShare({ title, text, url: href }).then((mode) => {
            if (mode === "copied") toast.success("Link copied");
          }).catch(() => {});
        }}
      >
        Share…
      </Button>
      <Button variant="ghost" onClick={() => downloadStory({ title, whenLabel, venue, url: href })}>
        Story image
      </Button>
    </div>
  );
}

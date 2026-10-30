"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { api, getUser } from "@/lib/api";
import { Button } from "@/components/ui";

type Result = { marked: boolean; alreadyIn: boolean; event: string; at: string; flagged: boolean; message: string };

/** Light self check-in page: opened from the venue QR or an NFC sticker. One tap, no forms. */
function CheckIn() {
  const { id } = useParams<{ id: string }>();
  const q = useSearchParams();
  const code = q.get("c");
  const tag = q.get("t");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const started = useRef(false);

  async function submit(withLocation: boolean) {
    setState("busy");
    let loc: { lat?: number; lng?: number; accuracy?: number } = {};
    if (withLocation && "geolocation" in navigator) {
      loc = await new Promise((resolve) =>
        navigator.geolocation.getCurrentPosition(
          (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
          () => resolve({}),
          { enableHighAccuracy: true, timeout: 6000, maximumAge: 30000 },
        ),
      );
    }
    try {
      const r = await api<Result>(`/api/v1/events/${id}/checkin`, {
        method: "POST",
        body: JSON.stringify({ code, tag, ...loc }),
      });
      setResult(r);
      setState("done");
    } catch (e) {
      setError((e as Error).message);
      setState("error");
    }
  }

  useEffect(() => {
    const ok = !!getUser();
    setSignedIn(ok);
    // The venue code only lives ~30 seconds, so check in straight away.
    if (ok && !started.current) {
      started.current = true;
      submit(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once on open
  }, []);

  const next = typeof window === "undefined" ? "/" : window.location.pathname + window.location.search;

  return (
    <div className="mx-auto max-w-md space-y-4 py-10 text-center">
      <p className="text-xs uppercase tracking-[0.2em] text-gold">Sign the register</p>
      {signedIn === false && (
        <div className="card space-y-3 p-6">
          <p>Sign in to Azantix to mark yourself present. Your student details are saved once, so next time it&apos;s one tap.</p>
          <a href={`/login?next=${encodeURIComponent(next)}`}>
            <Button>Sign in</Button>
          </a>
          <p className="text-xs text-paper/70">The code on the screen changes every 15 seconds. If it expires, just scan again.</p>
        </div>
      )}
      {state === "busy" && <p className="card p-6">Marking you present…</p>}
      {state === "done" && result && (
        <div className="card space-y-2 p-6">
          <p className="font-display text-3xl text-gold">{result.alreadyIn ? "Already on the register" : "You're in ✔"}</p>
          <p>{result.event}</p>
          <p className="text-sm text-paper/70">{new Date(result.at).toLocaleTimeString("en-ZA")}</p>
          {result.flagged && (
            <p className="text-xs text-ember">Your location looked far from the venue, so the organiser may double-check it.</p>
          )}
        </div>
      )}
      {state === "error" && (
        <div className="card space-y-3 p-6">
          <p>{error}</p>
          {error.includes("ticket for this event") ? (
            <a href={`/events/${id}`}><Button>Get a ticket for this event first</Button></a>
          ) : (
            <p className="text-xs text-paper/70">Scan the code on the screen again.</p>
          )}
        </div>
      )}
      <p className="text-xs text-paper/70">
        Location is only read at this moment to confirm you&apos;re at the venue. It&apos;s never used to block you, and the exact
        point is deleted after 30 days.
      </p>
      {error?.includes("students only") && (
        <a className="text-xs text-gold underline" href="/account/student">My student details</a>
      )}
    </div>
  );
}

export default function CheckInPage() {
  return (
    <Suspense>
      <CheckIn />
    </Suspense>
  );
}

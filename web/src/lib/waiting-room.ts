/** Waiting-room wording shared by the event page and tests. */
export function waitText(ahead: number, etaSeconds: number, early: boolean): string {
  const people = ahead === 0 ? "You're next." : `${ahead.toLocaleString("en-ZA")} ${ahead === 1 ? "person" : "people"} ahead of you.`;
  const lottery = early ? " You joined before the release, so your place was drawn at random." : "";
  return `${people} Estimated wait: ${formatWait(etaSeconds)}.${lottery}`;
}

export function formatWait(seconds: number): string {
  if (seconds < 60) return "under a minute";
  const m = Math.round(seconds / 60);
  if (m < 60) return `about ${m} minute${m === 1 ? "" : "s"}`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return `about ${h} hour${h === 1 ? "" : "s"}${rest ? ` ${rest} min` : ""}`;
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

type Turnstile = { render: (el: string, o: { sitekey: string; callback: (t: string) => void }) => void };

/** Cloudflare Turnstile token, only when a site key is configured. Resolves null otherwise. */
export function turnstileToken(): Promise<string | null> {
  if (!SITE_KEY || typeof window === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const run = () =>
      (window as unknown as { turnstile: Turnstile }).turnstile.render("#turnstile", { sitekey: SITE_KEY, callback: resolve });
    if ((window as unknown as { turnstile?: Turnstile }).turnstile) return run();
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    s.async = true;
    s.onload = run;
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
}

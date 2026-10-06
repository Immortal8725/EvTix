"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, captureReferral, captureSource, clearSession, getToken, getUser, type User } from "@/lib/api";
import { supportEmail, supportEmailIsPlaceholder } from "@/lib/site";
import { canonicalTheme, THEME_KEY, type ThemeId } from "@/lib/theme";

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [more, setMore] = useState(false);
  const scan = path.startsWith("/scanner") || path.startsWith("/embed");

  useEffect(() => {
    setUser(getUser());
    if (typeof window !== "undefined") {
      const query = new URLSearchParams(window.location.search);
      captureReferral(query.get("ref"));
      captureSource(query.get("src"));
    }
  }, [path]);

  useEffect(() => {
    if (!getToken()) return;
    let stop = false;
    api<User>("/api/v1/users/me")
      .then((me) => {
        if (stop) return;
        const theme = canonicalTheme(me.theme);
        document.documentElement.dataset.theme = theme;
        localStorage.setItem(THEME_KEY, theme);
        localStorage.setItem("vula.user", JSON.stringify({ ...me, theme }));
        setUser({ ...me, theme });
      })
      .catch(() => undefined);
    return () => {
      stop = true;
    };
  }, []);

  if (scan) {
    return <main className="min-h-screen">{children}</main>;
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--ink)_82%,transparent)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" className="flex items-center">
            <img src="/brand/wordmark.svg" alt="Azantix" className="logo-gold h-8 w-auto" />
            <img src="/brand/navy/wordmark-dark.svg" alt="Azantix" className="logo-navy h-8 w-auto" />
          </Link>
          <nav className="hidden items-center gap-5 text-sm text-muted md:flex">
            <Link href="/" className="hover:text-gold">Events</Link>
            <Link href="/campus/nearby" className="hover:text-gold">Map</Link>
            <Link href="/tickets" className="hover:text-gold">My tickets</Link>
            <Link href="/invite" className="hover:text-gold">Invite</Link>
            <details className="relative">
              <summary className="cursor-pointer list-none hover:text-gold">More</summary>
              <div className="absolute right-0 z-40 mt-2 w-48 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-3">
                <Link className="block py-1 hover:text-gold" href="/campus">Campus</Link>
                <Link className="block py-1 hover:text-gold" href="/resale">Resale</Link>
                <Link className="block py-1 hover:text-gold" href="/stokvels">Stokvels</Link>
                <Link className="block py-1 hover:text-gold" href="/jobs">Crew</Link>
              </div>
            </details>
            <details className="relative">
              <summary className="cursor-pointer list-none hover:text-gold">For organisers</summary>
              <div className="absolute right-0 z-40 mt-2 w-48 rounded-2xl border border-[var(--line)] bg-[var(--card)] p-3">
                <Link className="block py-1 hover:text-gold" href="/organizer">Organiser</Link>
                <Link className="block py-1 hover:text-gold" href="/scanner">Scanner</Link>
                <Link className="block py-1 hover:text-gold" href="/door">Door</Link>
              </div>
            </details>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button className="text-sm text-muted md:hidden" onClick={() => setMore((v) => !v)} type="button">
              Menu
            </button>
            {user ? (
              <>
                <span className="hidden text-sm text-muted sm:inline">{user.name}</span>
                <button
                  className="rounded-full border border-[var(--line)] px-3 py-1.5 text-sm hover:border-gold"
                  onClick={() => {
                    clearSession();
                    setUser(null);
                    router.push("/");
                  }}
                >
                  Sign out
                </button>
              </>
            ) : (
              <Link href="/login" className="rounded-full btn-fill px-4 py-1.5 text-sm font-semibold">
                Sign in
              </Link>
            )}
          </div>
        </div>
        {more && (
          <div className="grid gap-2 px-4 pb-4 text-sm md:hidden">
            <Link href="/">Events</Link>
            <Link href="/campus/nearby">Map</Link>
            <Link href="/tickets">My tickets</Link>
            <Link href="/invite">Invite</Link>
            <Link href="/organizer">For organisers</Link>
            <Link href="/scanner">Scanner</Link>
            <Link href="/door">Door</Link>
          </div>
        )}
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
      <footer className="border-t border-[var(--line)] px-4 py-8 text-center text-xs text-muted">
        Azantix · South Africa first · 3% + R3.50 per ticket · Fast 24h payouts · WhatsApp delivery
        <div className="mt-2">
          <a href={`mailto:${supportEmail}`} className="hover:text-gold">{supportEmail}</a>
          {supportEmailIsPlaceholder ? " · placeholder until the mailbox is live" : ""}
          {" · "}
          <Link href="/privacy" className="hover:text-gold">Privacy notice</Link>
        </div>
      </footer>
    </>
  );
}

function ThemeToggle() {
  async function choose(next: ThemeId) {
    document.documentElement.dataset.theme = next;
    localStorage.setItem(THEME_KEY, next);
    const user = getUser();
    if (!user || !getToken()) return;
    const nextUser = { ...user, theme: next };
    localStorage.setItem("vula.user", JSON.stringify(nextUser));
    try {
      const saved = await api<User>("/api/v1/users/profile", {
        method: "PUT",
        body: JSON.stringify({ theme: next }),
      });
      localStorage.setItem("vula.user", JSON.stringify({ ...nextUser, ...saved, theme: canonicalTheme(saved.theme) }));
    } catch {
      /* The local choice still paints. The profile write retries on the next change. */
    }
  }

  return (
    <div className="theme-toggle flex rounded-full border border-[var(--line)] p-0.5 text-xs font-semibold" role="group" aria-label="Theme">
      <button type="button" className="theme-opt theme-gold" onClick={() => choose("gold")}>
        Gold
      </button>
      <button type="button" className="theme-opt theme-navy" onClick={() => choose("navy")}>
        Navy
      </button>
    </div>
  );
}

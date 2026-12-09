"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, captureReferral, captureSource, clearSession, getToken, getUser, saveUser, SESSION_EVENT, type User } from "@/lib/api";
import { needsUserRefresh } from "@/lib/session";
import { supportEmail } from "@/lib/site";
import { ThemeToggle } from "@/components/theme-toggle";
import { RoleSwitcher } from "@/components/role-switcher";
import { sectionsFor } from "@/lib/roles";
import { LanguageSwitcher } from "@/lib/i18n";

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [more, setMore] = useState(false);
  const scan = path.startsWith("/scanner") || path.startsWith("/embed");

  // Re-read the stored session whenever it changes (role switch, sign in, sign out), on any page.
  useEffect(() => {
    const sync = () => setUser(getUser());
    window.addEventListener(SESSION_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SESSION_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  // Older door unlocks saved a placeholder "Gate" user with no granted roles. Fetch the real account
  // so the switcher lists every role this number holds and switching gets a full token back.
  useEffect(() => {
    const stored = getUser();
    if (!getToken() || !needsUserRefresh(stored)) return;
    api<User>("/api/v1/users/me")
      .then((me) => saveUser({ ...me, role: stored?.role || me.role }))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setUser(getUser());
    if (typeof window !== "undefined") {
      const query = new URLSearchParams(window.location.search);
      captureReferral(query.get("ref"));
      captureSource(query.get("src"));
    }
  }, [path]);

  if (scan) {
    // The scanner and embeds stay dark (high-contrast / sunlight mode is a follow-up).
    return (
      <main id="main" tabIndex={-1} data-theme="dark" className="min-h-screen bg-[var(--bg)] text-[var(--fg)]">
        {children}
      </main>
    );
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--bg)_82%,transparent)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" className="font-display text-2xl tracking-tight">
            Azantix<span className="text-gold">.</span>
          </Link>
          <nav className="hidden items-center gap-5 text-sm text-muted md:flex">
            <Link href="/" className="hover:text-gold">Events</Link>
            <Link href="/explore" className="hover:text-gold">Explore</Link>
            <Link href="/campus/nearby" className="hover:text-gold">Map</Link>
            <Link href="/tickets" className="hover:text-gold">My tickets</Link>
            <Link href="/following" className="hover:text-gold">Following</Link>
            <Link href="/blog" className="hover:text-gold">Blog</Link>
            <Link href="/refunds" className="hover:text-gold">Refunds</Link>
            <Link href="/account/marketing" className="hover:text-gold">Messages</Link>
            <Link href="/invite" className="hover:text-gold">Invite</Link>
            <details className="relative">
              <summary className="cursor-pointer list-none hover:text-gold">More</summary>
              <div className="absolute right-0 z-40 mt-2 w-48 rounded-2xl border border-line bg-card p-3">
                <Link className="block py-1 hover:text-gold" href="/campus">Campus</Link>
                <Link className="block py-1 hover:text-gold" href="/campus/societies">Societies</Link>
                <Link className="block py-1 hover:text-gold" href="/resale">Resale</Link>
                <Link className="block py-1 hover:text-gold" href="/stokvels">Stokvels</Link>
                <Link className="block py-1 hover:text-gold" href="/jobs">Crew</Link>
                <Link className="block py-1 hover:text-gold" href="/vendor">Vendors</Link>
                <Link className="block py-1 hover:text-gold" href="/affiliate">Affiliates</Link>
              </div>
            </details>
            <details className="relative">
              <summary className="cursor-pointer list-none hover:text-gold">For organisers</summary>
              <div className="absolute right-0 z-40 mt-2 w-48 rounded-2xl border border-line bg-card p-3">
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
                <div className="hidden md:block">
                  <RoleSwitcher user={user} onSwitched={setUser} compact />
                </div>
                <Link href="/applications" className="hidden whitespace-nowrap text-sm text-muted hover:text-gold lg:inline" title="My applications">
                  {user.name}
                </Link>
                <button
                  className="rounded-full border border-line px-3 py-1.5 text-sm hover:border-gold"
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
              <Link href="/login" className="rounded-full bg-gold px-4 py-1.5 text-sm font-semibold text-ink">
                Sign in
              </Link>
            )}
          </div>
        </div>
        {more && (
          <div className="grid gap-2 px-4 pb-4 text-sm md:hidden">
            {user && <RoleSwitcher user={user} onSwitched={setUser} />}
            {sectionsFor(user?.role).map((sec) => (
              <div key={sec.title} className="grid gap-2 rounded-2xl border border-line p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">{sec.title}</p>
                {sec.links.map((l) => (
                  <Link key={l.href} href={l.href} onClick={() => setMore(false)}>{l.label}</Link>
                ))}
              </div>
            ))}
            <Link href="/">Events</Link>
            <Link href="/campus/nearby">Map</Link>
            <Link href="/tickets">My tickets</Link>
            <Link href="/following">Following</Link>
            <Link href="/blog">Blog</Link>
            <Link href="/refunds">Refunds</Link>
            <Link href="/account/marketing">Messages</Link>
            <Link href="/invite">Invite</Link>
            <Link href="/applications">My applications</Link>
            {!user || user.role === "buyer" ? <Link href="/organizer">For organisers</Link> : null}
          </div>
        )}
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
      <footer className="border-t border-[var(--line)] px-4 py-8 text-center text-xs text-muted">
        <p className="mx-auto max-w-md break-words">Azantix · Event tickets made in South Africa</p>
        <div className="mt-3"><LanguageSwitcher /></div>
        <nav aria-label="Footer" className="mx-auto mt-3 flex max-w-md flex-wrap justify-center gap-x-4 gap-y-2">
          <a href={`mailto:${supportEmail}`} className="break-all hover:text-gold">{supportEmail}</a>
          <Link href="/blog" className="hover:text-gold">Blog</Link>
          <Link href="/privacy" className="hover:text-gold">Privacy notice</Link>
          <Link href="/terms" className="hover:text-gold">Terms of use</Link>
          <Link href="/account/delete" className="hover:text-gold">Delete my data</Link>
        </nav>
        <p className="mt-4">
          Made and powered by{" "}
          <a href="https://cyberforgetech.co.za" target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-gold">
            CyberForgeTech.co.za
          </a>
        </p>
      </footer>
    </>
  );
}

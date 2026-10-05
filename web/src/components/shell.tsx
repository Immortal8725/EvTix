"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { captureReferral, clearSession, getUser, type User } from "@/lib/api";

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const scan = path.startsWith("/scanner") || path.startsWith("/embed");

  useEffect(() => {
    setUser(getUser());
    if (typeof window !== "undefined") {
      captureReferral(new URLSearchParams(window.location.search).get("ref"));
    }
  }, [path]);

  if (scan) {
    return <main className="min-h-screen">{children}</main>;
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--ink)_82%,transparent)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" className="font-display text-2xl tracking-tight">
            EvTix<span className="text-gold">.</span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-paper/75 md:flex">
            <Link href="/" className="hover:text-gold">Events</Link>
            <Link href="/campus/nearby" className="hover:text-gold">Map</Link>
            <Link href="/campus" className="hover:text-gold">Campus</Link>
            <Link href="/resale" className="hover:text-gold">Resale</Link>
            <Link href="/jobs" className="hover:text-gold">Crew</Link>
            <Link href="/stokvels" className="hover:text-gold">Stokvels</Link>
            <Link href="/tickets" className="hover:text-gold">My tickets</Link>
            <Link href="/invite" className="hover:text-gold">Invite</Link>
            <Link href="/organizer" className="hover:text-gold">Organiser</Link>
            <Link href="/scanner" className="hover:text-gold">Scanner</Link>
            <Link href="/door" className="hover:text-gold">Door</Link>
          </nav>
          <div className="flex items-center gap-2">
            {user ? (
              <>
                <span className="hidden text-sm text-paper/60 sm:inline">{user.name}</span>
                <button
                  className="rounded-full border border-[var(--line)] px-3 py-1.5 text-sm hover:border-gold/50"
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
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
      <footer className="border-t border-[var(--line)] px-4 py-8 text-center text-xs text-paper/45">
        EvTix · South Africa first · 3% + R3.50 per ticket · Fast 24h payouts · WhatsApp delivery
        <div className="mt-2">
          <Link href="/privacy" className="hover:text-gold">Privacy notice</Link>
        </div>
        <div className="mt-2 flex flex-wrap justify-center gap-4 md:hidden">
          <Link href="/resale">Resale</Link>
          <Link href="/jobs">Crew</Link>
          <Link href="/stokvels">Stokvels</Link>
          <Link href="/campus/nearby">Map</Link>
          <Link href="/campus">Campus</Link>
          <Link href="/tickets">Tickets</Link>
          <Link href="/organizer">Organiser</Link>
          <Link href="/scanner">Scan</Link>
          <Link href="/door">Door</Link>
          <Link href="/privacy">Privacy</Link>
        </div>
      </footer>
    </>
  );
}

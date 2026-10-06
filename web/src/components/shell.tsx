"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AxMark, Wordmark } from "@/components/brand-mark";
import { captureReferral, captureSource, clearSession, getUser, type User } from "@/lib/api";
import { supportEmail, supportEmailIsPlaceholder } from "@/lib/site";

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

  if (scan) {
    return <main className="min-h-screen">{children}</main>;
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[rgba(212,175,55,0.28)] bg-[color-mix(in_srgb,#0A0A0A_88%,transparent)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            <AxMark className="h-9 w-9" title="Azantix" />
            <span className="leading-none">
              <Wordmark className="block text-[1.15rem]" />
              <span className="mt-1 hidden text-[9px] tracking-[0.28em] text-champagne sm:block">ACCESS, ELEVATED.</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-5 text-sm text-champagne md:flex">
            <Link href="/" className="hover:text-gold">Events</Link>
            <Link href="/campus/nearby" className="hover:text-gold">Map</Link>
            <Link href="/tickets" className="hover:text-gold">My tickets</Link>
            <Link href="/invite" className="hover:text-gold">Invite</Link>
            <details className="relative">
              <summary className="cursor-pointer list-none hover:text-gold">More</summary>
              <div className="absolute right-0 z-40 mt-2 w-48 rounded-2xl border border-[rgba(212,175,55,0.35)] bg-[#121212] p-3">
                <Link className="block py-1 hover:text-gold" href="/campus">Campus</Link>
                <Link className="block py-1 hover:text-gold" href="/resale">Resale</Link>
                <Link className="block py-1 hover:text-gold" href="/stokvels">Stokvels</Link>
                <Link className="block py-1 hover:text-gold" href="/jobs">Crew</Link>
              </div>
            </details>
            <details className="relative">
              <summary className="cursor-pointer list-none hover:text-gold">For organisers</summary>
              <div className="absolute right-0 z-40 mt-2 w-48 rounded-2xl border border-[rgba(212,175,55,0.35)] bg-[#121212] p-3">
                <Link className="block py-1 hover:text-gold" href="/organizer">Organiser</Link>
                <Link className="block py-1 hover:text-gold" href="/scanner">Scanner</Link>
                <Link className="block py-1 hover:text-gold" href="/door">Door</Link>
              </div>
            </details>
          </nav>
          <div className="flex items-center gap-2">
            <button className="text-sm text-champagne md:hidden" onClick={() => setMore((v) => !v)} type="button">
              Menu
            </button>
            {user ? (
              <>
                <span className="hidden text-sm text-champagne sm:inline">{user.name}</span>
                <button
                  className="rounded-full border border-[rgba(212,175,55,0.45)] px-3 py-1.5 text-sm hover:border-gold"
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
              <Link href="/login" className="btn-metal rounded-full px-4 py-1.5 text-sm font-semibold text-ink">
                Sign in
              </Link>
            )}
          </div>
        </div>
        {more && (
          <div className="grid gap-2 px-4 pb-4 text-sm text-champagne md:hidden">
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
      <footer className="border-t border-[rgba(212,175,55,0.28)] px-4 py-8 text-center text-xs text-champagne">
        <p className="font-display tracking-[0.22em] text-paper">AZANTIX</p>
        <p className="mt-2">South Africa first · 3% + R3.50 per ticket · Fast 24h payouts · WhatsApp delivery</p>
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

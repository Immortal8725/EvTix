"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, captureReferral, captureSource, clearSession, getToken, getUser, saveUser, SESSION_EVENT, type User } from "@/lib/api";
import { needsUserRefresh } from "@/lib/session";
import { supportEmail } from "@/lib/site";
import { AzantixMark } from "@/components/azantix-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { RoleSwitcher } from "@/components/role-switcher";
import { sectionsFor } from "@/lib/roles";
import { LanguageSwitcher } from "@/lib/i18n";

type Menu = "events" | "account" | "workspace";

const panelClass = "absolute z-40 mt-1 w-56 max-w-[calc(100vw-2rem)] max-h-[min(65dvh,28rem)] overflow-y-auto rounded-xl border border-line bg-card p-2 shadow-lg";

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const headerRef = useRef<HTMLElement>(null);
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

  useEffect(() => {
    if (!menu) return;
    const pointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) setMenu(null);
    };
    const focus = (event: FocusEvent) => {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) setMenu(null);
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      headerRef.current?.querySelector<HTMLButtonElement>(`[aria-controls="az-menu-${menu}"]`)?.focus();
      setMenu(null);
    };
    document.addEventListener("pointerdown", pointer);
    document.addEventListener("focusin", focus);
    document.addEventListener("keydown", keyboard);
    return () => {
      document.removeEventListener("pointerdown", pointer);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("keydown", keyboard);
    };
  }, [menu]);

  // Close menus when navigation occurs outside the header (including history navigation).
  useEffect(() => setMenu(null), [path]);

  const sections = sectionsFor(user?.role);
  const matches = (href: string) => path === href || (href !== "/" && path.startsWith(`${href}/`));

  const navLink = (href: string, label: string) => (
    <Link href={href} aria-current={path === href ? "page" : undefined} onClick={() => setMenu(null)}
      className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-md text-sm font-semibold ${matches(href) ? "text-paper" : "text-muted hover:text-paper"}`}>
      {label}
    </Link>
  );
  const menuLink = (href: string, label: string) => (
    <Link key={href} href={href} aria-current={path === href ? "page" : undefined} onClick={() => setMenu(null)}
      className={`flex min-h-11 items-center rounded-lg px-3 py-2 text-sm hover:bg-input ${path === href ? "bg-input font-semibold" : ""}`}>
      {label}
    </Link>
  );
  const toggle = (id: Menu, label: string, name: string, style: string) => (
    <button type="button" aria-label={name} aria-expanded={menu === id}
      aria-controls={menu === id ? `az-menu-${id}` : undefined}
      onClick={() => setMenu((open) => open === id ? null : id)}
      className={`min-h-11 whitespace-nowrap rounded-md text-sm text-muted hover:text-paper ${style}`}>
      {label}
    </button>
  );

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
      <header ref={headerRef} className="sticky top-0 z-30 border-b border-line bg-page">
        <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto] items-center gap-x-3 px-4 pb-1 pt-2 sm:flex sm:justify-between sm:gap-4 sm:py-2">
          <Link href="/" aria-label="Azantix home" className="col-start-1 row-start-1 inline-flex min-h-11 min-w-11 w-fit items-center justify-center text-paper" onClick={() => setMenu(null)}>
            <AzantixMark />
          </Link>
          <nav aria-label="Main navigation" className="col-start-1 col-span-2 row-start-2 flex items-center gap-4 sm:gap-5">
            <div className="relative flex items-center">
              {navLink("/", "Events")}
              {toggle("events", "⌄", "More ways to find events", "ml-1 min-h-11 min-w-11")}
              {menu === "events" && (
                <div id="az-menu-events" className={`${panelClass} left-0`}>
                  {menuLink("/explore", "Explore")}
                  {menuLink("/campus/nearby", "Map")}
                  {menuLink("/campus", "Campus events")}
                  {menuLink("/campus/societies", "Societies")}
                  {menuLink("/resale", "Ticket resale")}
                  {menuLink("/stokvels", "Stokvels")}
                </div>
              )}
            </div>
            {navLink("/tickets", "My tickets")}
          </nav>
          <div className="col-start-2 row-start-1 flex items-center gap-2">
            {sections.length > 0 && (
              <div className="sm:relative">
                {toggle("workspace", "Workspace", "Workspace", "px-2")}
                {menu === "workspace" && (
                  <div id="az-menu-workspace" className={`${panelClass} right-4 top-12 sm:right-0 sm:top-auto`}>
                    {sections.map((section) => (
                      <section key={section.title} aria-label={section.title}>
                        <p className="px-3 py-2 text-xs font-semibold text-muted">{section.title}</p>
                        {section.links.map(({ href, label }) => menuLink(href, label))}
                      </section>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="relative">
              {toggle("account", user ? "Account" : "More", user ? "Account" : "More options", "px-2")}
              {menu === "account" && (
                <div id="az-menu-account" className={`${panelClass} right-0`}>
                  {user && (
                    <>
                      <p className="truncate px-3 py-2 text-xs font-semibold text-muted" title={user.name}>{user.name}</p>
                      <RoleSwitcher user={user} onSwitched={(u) => { setUser(u); setMenu(null); }} />
                      {menuLink("/following", "Following")}
                      {menuLink("/account/marketing", "Message preferences")}
                      {menuLink("/applications", "My applications")}
                      {menuLink("/invite", "Invite friends")}
                    </>
                  )}
                  {menuLink("/refunds", "Refunds")}
                  <div className="px-3 py-2"><ThemeToggle /></div>
                  {user && (
                    <button
                      type="button"
                      className="block min-h-11 w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-input"
                      onClick={() => {
                        clearSession();
                        setUser(null);
                        setMenu(null);
                        router.push("/");
                      }}
                    >
                      Sign out
                    </button>
                  )}
                </div>
              )}
            </div>
            {!user && (
              <Link href="/login" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-gold px-4 text-sm font-semibold text-ink" onClick={() => setMenu(null)}>
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
      <footer className="border-t border-[var(--line)] px-4 py-8 text-center text-xs text-muted">
        <p className="mx-auto max-w-md break-words">Azantix · Event tickets made in South Africa</p>
        <div className="mt-3"><LanguageSwitcher /></div>
        <nav aria-label="Footer" className="mx-auto mt-3 flex max-w-md flex-wrap justify-center gap-x-4 gap-y-2">
          <a href={`mailto:${supportEmail}`} className="break-all hover:text-gold">{supportEmail}</a>
          <Link href="/blog" className="hover:text-gold">Blog</Link>
          <Link href="/organizer" className="hover:text-gold">For organisers</Link>
          <Link href="/jobs" className="hover:text-gold">Crew</Link>
          <Link href="/vendor" className="hover:text-gold">Vendors</Link>
          <Link href="/affiliate" className="hover:text-gold">Affiliates</Link>
          <Link href="/privacy" className="hover:text-gold">Privacy notice</Link>
          <Link href="/terms" className="hover:text-gold">Terms of use</Link>
          <Link href="/account/delete" className="hover:text-gold">Delete my data</Link>
        </nav>
      </footer>
    </>
  );
}

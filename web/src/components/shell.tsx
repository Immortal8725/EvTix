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
import { Bell } from "lucide-react";
import { HomeBottomNav } from "@/components/home-bottom-nav";

type Menu = "events" | "account" | "workspace";

const panelClass = "absolute inset-x-3 top-full z-40 mt-2 max-h-[min(68dvh,30rem)] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-card p-2 text-paper shadow-xl sm:inset-x-auto sm:w-72";
const groupLabel = "px-3 pb-1 pt-2 text-xs font-semibold text-muted";
const panelHeading = "mb-1 border-b border-line px-3 pb-3 pt-2";
const discover = [
  { title: "Discover", links: [["/explore", "Search events"], ["/explore?view=venue", "By venue"], ["/campus/nearby", "Map"], ["/campus/nearby?view=near", "Near me"]] },
  { title: "Community", links: [["/campus", "My campus"], ["/following", "Following"], ["/campus/societies", "Societies"], ["/resale", "Ticket resale"], ["/stokvels", "Stokvels"]] },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const scan = path.startsWith("/scanner") || path.startsWith("/embed");
  const home = path === "/";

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
      className={`flex min-h-11 items-center rounded-xl px-3 py-2 text-sm font-medium hover:bg-input focus-visible:bg-input ${path === href ? "bg-input font-semibold" : ""}`}>
      {label}
    </Link>
  );
  const toggle = (id: Menu, label: string, name: string, style: string) => (
    <button type="button" aria-label={name} aria-expanded={menu === id}
      aria-controls={menu === id ? `az-menu-${id}` : undefined}
      onClick={() => setMenu((open) => open === id ? null : id)}
      className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full text-sm font-semibold transition-colors hover:bg-input hover:text-paper ${menu === id ? "bg-input text-paper" : "text-muted"} ${style}`}>
      {label}
      <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" className={`h-3.5 w-3.5 shrink-0 motion-safe:transition-transform ${menu === id ? "rotate-180" : ""}`}>
        <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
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
      <header ref={headerRef} data-theme={home ? "dark" : undefined} className={`sticky top-0 z-30 border-b border-line bg-page ${home ? "ig-home text-paper" : ""}`}>
        <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto] items-center gap-x-3 px-4 pb-1 pt-2 sm:flex sm:justify-between sm:gap-4 sm:py-2">
          <Link href="/" aria-label="Azantix home" className={`col-start-1 row-start-1 inline-flex min-h-11 min-w-11 w-fit items-center justify-center gap-2 text-paper ${home ? "font-display text-2xl" : ""}`} onClick={() => setMenu(null)}>
            <AzantixMark />
            {home && <span>Azantix</span>}
          </Link>
          <nav aria-label="Main navigation" className={`col-start-1 col-span-2 row-start-2 items-center gap-3 sm:gap-4 ${home ? "hidden sm:flex" : "flex"}`}>
            {navLink("/", "Events")}
            <div className="sm:relative">
              {toggle("events", "Explore", "Explore", "px-2.5")}
              {menu === "events" && (
                <div id="az-menu-events" className={`${panelClass} sm:left-0 sm:w-80`}>
                  <div className={panelHeading}>
                    <p className="font-semibold">Explore Azantix</p>
                    <p className="mt-0.5 text-xs text-muted">Find local activities, events and communities.</p>
                  </div>
                  <div className="grid grid-cols-2 gap-x-2">
                    {discover.map((group) => (
                      <section key={group.title} aria-label={group.title}>
                        <p className={groupLabel}>{group.title}</p>
                        {group.links.map(([href, label]) => menuLink(href, label))}
                      </section>
                    ))}
                  </div>
                  <section aria-label="From Azantix" className="mt-1 border-t border-line">
                    <p className={groupLabel}>From Azantix</p>
                    {menuLink("/blog", "Blog")}
                  </section>
                </div>
              )}
            </div>
            {navLink("/tickets", "My tickets")}
          </nav>
          <div className="col-start-2 row-start-1 flex items-center gap-2">
            {home && (
              <Link href="/account/notifications" aria-label="Notifications" className="inline-flex size-11 items-center justify-center rounded-full text-paper hover:bg-input" onClick={() => setMenu(null)}>
                <Bell className="size-5" aria-hidden="true" />
              </Link>
            )}
            {sections.length > 0 && (
              <div className="sm:relative">
                {toggle("workspace", "Workspace", "Workspace", "px-2")}
                {menu === "workspace" && (
                  <div id="az-menu-workspace" className={`${panelClass} sm:right-0`}>
                    <p className={`${panelHeading} font-semibold`}>Your workspace</p>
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
            <div className="sm:relative">
              {toggle("account", user || home ? "Account" : "More", user || home ? "Account" : "More options", home ? "px-2 !text-gold" : "px-2")}
              {menu === "account" && (
                <div id="az-menu-account" className={`${panelClass} sm:right-0`}>
                  <p className={`${panelHeading} font-semibold`}>{user ? "Your account" : "Azantix links"}</p>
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
                  <section aria-label="More from Azantix" className="mt-1 border-t border-line">
                    <p className={groupLabel}>More from Azantix</p>
                    {menuLink("/organizer", "For organisers")}
                  </section>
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
            {!home && <ThemeToggle />}
            {!user && !home && (
              <Link href="/login" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-gold px-4 text-sm font-semibold text-ink" onClick={() => setMenu(null)}>
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>
      {home ? (
        <main id="main" tabIndex={-1} data-theme="dark" className="ig-home w-full flex-1 bg-page pb-20 text-paper md:pb-0">{children}</main>
      ) : (
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
      )}
      <footer data-theme={home ? "dark" : undefined} className={`border-t border-[var(--line)] px-4 py-8 text-center text-xs text-muted ${home ? "ig-home bg-page pb-24 md:pb-8" : ""}`}>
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
        <p className="mx-auto mt-4 max-w-md break-words text-[11px] text-muted">
          Made and powered by{" "}
          <a href="https://cyberforgetech.co.za" target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-gold">
            Cyberforgetech.co.za
          </a>
        </p>
      </footer>
      <HomeBottomNav />
    </>
  );
}

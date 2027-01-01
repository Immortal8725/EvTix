"use client";

import Link from "next/link";
import { VideoUploadPill } from "@/components/video-upload-status";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { ChromeContext, isAutoHideExcluded, notifyChromeRoute, useAutoHideChrome } from "@/lib/use-auto-hide-chrome";
import { api, captureReferral, captureSource, clearSession, getToken, getUser, saveUser, setSession, SESSION_EVENT, type AuthResult, type User } from "@/lib/api";
import { needsUserRefresh } from "@/lib/session";
import { supportEmail } from "@/lib/site";
import { AzantixMark } from "@/components/azantix-mark";
import { ModeSwitch } from "@/components/theme-toggle";
import { capabilitySections, isToolPath, roleToActivate } from "@/lib/roles";
import { LanguageSwitcher } from "@/lib/i18n";
import { Bell, MessageCircle, Search, SquarePlus } from "lucide-react";
import { openPostComposer, signInHref } from "@/lib/post-composer";
import { fetchDmThreads } from "@/lib/social-phases";
import { HomeBottomNav, HOME_TABS, tabActive } from "@/components/home-bottom-nav";
import { CreateSheet, CreateTriggerButton } from "@/components/create-sheet";
import { NewPostComposerHost } from "@/components/new-post-composer";
import { MenuDrawerButton } from "@/components/menu-drawer";
import { ScrollArrows } from "@/components/scroll-arrows";

type Menu = "events" | "account" | "workspace";

const panelClass = "absolute inset-x-3 top-full z-40 mt-2 max-h-[min(68dvh,30rem)] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-card p-2 text-paper shadow-xl sm:inset-x-auto sm:w-72";
const groupLabel = "px-3 pb-1 pt-2 text-xs font-semibold text-muted";
const panelHeading = "mb-1 border-b border-line px-3 pb-3 pt-2";
function ChromeQueryRoute() {
  const search = useSearchParams();
  const key = search?.toString() ?? "";
  const previous = useRef(key);
  useEffect(() => {
    if (previous.current !== key) {
      previous.current = key;
      notifyChromeRoute();
    }
  }, [key]);
  return null;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [desktopCreateOpen, setDesktopCreateOpen] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const headerRef = useRef<HTMLElement>(null);
  const chromeHidden = useAutoHideChrome(path, Boolean(menu) || desktopCreateOpen);
  const scan = path.startsWith("/scanner") || path.startsWith("/embed");
  // Social screens keep a slim footer so the feed, not the site links, fills the phone.
  // The remaining screens brought onto the Azantix identity share the slim social footer.
  const social =
    path === "/jobs" || path === "/tickets" || path === "/profile" || path.startsWith("/u/") || path === "/login" ||
    path === "/resale" || path.startsWith("/resale/") ||
    path === "/market" ||
    path === "/messages" || path === "/dashboard" ||
    path === "/account/notifications" ||
    (path.startsWith("/events/") && path.split("/").length === 3) ||
    path === "/organizer" || path.startsWith("/organizer/");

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

  // Fetch real unread DM count when signed in (never fabricated; badge only renders when > 0).
  useEffect(() => {
    if (!getToken()) {
      setUnreadMessages(0);
      return;
    }
    let live = true;
    fetchDmThreads()
      .then((res) => {
        if (!live) return;
        const total = [...(res.active || []), ...(res.requests || [])].reduce(
          (sum, t) => sum + (Number.isFinite(t.unreadCount) ? t.unreadCount : 0),
          0,
        );
        setUnreadMessages(total);
      })
      .catch(() => {
        if (live) setUnreadMessages(0);
      });
    return () => {
      live = false;
    };
  }, [path, user]);

  // Tools this account can open, from every role it holds. No role switcher: one Azantix account.
  const sections = capabilitySections(user);

  // The server authorises the role on the current token. When a tool page opens and the token is on
  // another role, quietly move it to a held role the tool accepts before the page loads its data.
  const [toolReady, setToolReady] = useState<string | null>(null);
  useEffect(() => {
    if (!isToolPath(path)) return;
    let live = true;
    (async () => {
      const target = getToken() ? roleToActivate(path, getUser()) : null;
      if (target) {
        try {
          const res = await api<AuthResult>("/api/v1/users/role", { method: "POST", body: JSON.stringify({ role: target }) });
          setSession(res.accessToken, res.user);
          if (live) setUser(res.user);
        } catch {
          /* the page shows its own refusal if the tool is not open to this account */
        }
      }
      if (live) setToolReady(path);
    })();
    return () => {
      live = false;
    };
  }, [path]);
  const holdTool = isToolPath(path) && toolReady !== path;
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
    <ChromeContext.Provider value={chromeHidden}>
      <header ref={headerRef} data-chrome="top" data-chrome-hidden={chromeHidden ? "true" : "false"} aria-hidden={chromeHidden ? true : undefined} className="sticky top-0 z-40 border-b border-line bg-page text-paper" style={{ backgroundColor: "var(--bg)" }}>
        <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto] items-center gap-x-3 px-4 pb-1 pt-2 sm:flex sm:justify-between sm:gap-4 sm:py-2">
          <div className="col-start-1 row-start-1 flex items-center gap-1">
          <MenuDrawerButton user={user} />
          <Link href="/" aria-label="Azantix home" className="inline-flex min-h-11 min-w-11 w-fit items-center justify-center gap-2 font-display text-2xl text-paper" onClick={() => setMenu(null)}>
            <AzantixMark />
            <span>Azantix</span>
          </Link>
          </div>
          <nav aria-label="Main tabs" className="hidden md:flex md:items-center md:gap-1">
            {HOME_TABS.map(({ href, label, icon: Icon }) => {
              const fullLabel = href === "/jobs" ? "Event Crew (Gigs)" : label;
              const on = tabActive(path, href);
              return (
                <Link key={label} href={href} aria-current={on ? "page" : undefined} aria-label={fullLabel !== label ? fullLabel : undefined} title={fullLabel !== label ? fullLabel : undefined} onClick={() => setMenu(null)}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold hover:bg-input ${on ? "text-gold" : "text-paper"}`}>
                  <Icon className="size-5" aria-hidden="true" />
                  {label}
                </Link>
              );
            })}
          </nav>
          <div className="col-start-2 row-start-1 flex items-center gap-1 sm:gap-1.5">
            {/* Mobile & tablet compact action trio: [+], Search, Messages (with real unread badge) */}
            <button
              type="button"
              aria-label="Create new post"
              onClick={() => {
                setMenu(null);
                if (!getToken()) {
                  router.push(signInHref(path || "/"));
                  return;
                }
                openPostComposer({ intent: "write" });
              }}
              className="inline-flex size-10 items-center justify-center rounded-full text-paper transition-colors hover:bg-input hover:text-[var(--gold-text)] md:hidden"
            >
              <SquarePlus className="size-6 stroke-[2]" aria-hidden="true" />
            </button>
            <Link
              href="/explore"
              aria-label="Search Azantix"
              onClick={() => setMenu(null)}
              className="inline-flex size-10 items-center justify-center rounded-full text-paper transition-colors hover:bg-input hover:text-[var(--gold-text)] md:hidden"
            >
              <Search className="size-6 stroke-[2]" aria-hidden="true" />
            </Link>
            <span className="hidden md:inline-flex">
              <CreateTriggerButton onClick={() => { setMenu(null); setDesktopCreateOpen(true); }} />
            </span>
            <Link
              href="/messages"
              aria-label={unreadMessages > 0 ? `Messages (${unreadMessages} unread)` : "Messages"}
              className="relative inline-flex size-10 items-center justify-center rounded-full text-paper transition-colors hover:bg-input hover:text-[var(--gold-text)] sm:size-11"
              onClick={() => setMenu(null)}
            >
              <MessageCircle className="size-6 stroke-[2] md:size-5" aria-hidden="true" />
              {unreadMessages > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-action px-1 text-[10px] font-bold leading-none text-action-fg ring-2 ring-page"
                >
                  {unreadMessages > 99 ? "99+" : unreadMessages}
                </span>
              )}
            </Link>
            <Link href="/account/notifications" aria-label="Notifications" className="hidden md:inline-flex size-11 items-center justify-center rounded-full text-paper hover:bg-input" onClick={() => setMenu(null)}>
              <Bell className="size-5" aria-hidden="true" />
            </Link>
            {sections.length > 0 && (
              <div className="hidden md:block sm:relative">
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
            <div className="hidden md:block sm:relative">
              {toggle("account", "Account", "Account menu", "px-2 !text-gold")}
              {menu === "account" && (
                <div id="az-menu-account" className={`${panelClass} sm:right-0`}>
                  <p className={`${panelHeading} font-semibold`}>{user ? "Your account" : "Azantix links"}</p>
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="text-sm text-muted">Theme</span>
                    <ModeSwitch />
                  </div>
                  {user && (
                    <>
                      <p className="truncate px-3 py-2 text-xs font-semibold text-muted" title={user.name}>{user.name}</p>
                      {menuLink("/messages", "Messages")}
                      {menuLink("/squads", "Squads")}
                      {menuLink("/communities", "Communities")}
                      {menuLink("/following", "Following")}
                      {menuLink("/account/marketing", "Message preferences")}
                      {menuLink("/applications", "My applications")}
                      {menuLink("/invite", "Invite friends")}
                    </>
                  )}
                  {!user && menuLink("/login", "Sign in")}
                  {menuLink("/refunds", "Refunds")}
                  {menuLink("/privacy", "Privacy notice")}
                  {menuLink("/terms", "Terms of use")}
                  {menuLink("/refund-policy", "Refund policy")}
                  {menuLink("/account/delete", "Delete my data")}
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
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className={`w-full flex-1 bg-page pb-20 text-paper md:pb-0 ${path === "/" ? "" : "mx-auto max-w-6xl px-4 py-6"}`}>{holdTool ? <p className="py-10 text-center text-sm text-muted">Loading…</p> : children}</main>
      <footer data-site-footer className={`border-t border-[var(--line)] bg-page px-4 pb-24 text-center text-xs text-muted ${social ? "py-4 md:pb-4" : "py-8 md:pb-8"}`}>
        {social ? (
          <nav aria-label="Footer" className="mx-auto flex max-w-md flex-wrap justify-center gap-x-4 gap-y-1">
            <Link href="/help" className="hover:text-gold">Help</Link>
            <Link href="/privacy" className="hover:text-gold">Privacy</Link>
            <Link href="/terms" className="hover:text-gold">Terms</Link>
            <Link href="/refund-policy" className="hover:text-gold">Refund policy</Link>
            <Link href="/account/delete" className="hover:text-gold">Delete my data</Link>
          </nav>
        ) : (
        <>
        <p className="mx-auto max-w-md break-words">Azantix · Event tickets made in South Africa</p>
        <div className="mt-3"><LanguageSwitcher /></div>
        <nav aria-label="Footer" className="mx-auto mt-3 flex max-w-md flex-wrap justify-center gap-x-4 gap-y-2">
          <a href={`mailto:${supportEmail}`} className="break-all hover:text-gold">{supportEmail}</a>
          <Link href="/blog" className="hover:text-gold">Blog</Link>
          <Link href="/organizer" className="hover:text-gold">For organisers</Link>
          <Link href="/jobs" className="hover:text-gold">Event Crew (Gigs)</Link>
          <Link href="/vendor" className="hover:text-gold">Vendors</Link>
          <Link href="/affiliate" className="hover:text-gold">Affiliates</Link>
          <Link href="/privacy" className="hover:text-gold">Privacy notice</Link>
          <Link href="/terms" className="hover:text-gold">Terms of use</Link>
          <Link href="/refund-policy" className="hover:text-gold">Refund policy</Link>
          <Link href="/account/delete" className="hover:text-gold">Delete my data</Link>
        </nav>
        </>
        )}
        <p className={`mx-auto max-w-md ${social ? "mt-2" : "mt-4"} break-words text-[11px] text-muted`}>
          Made and powered by{" "}
          <a href="https://cyberforgetech.co.za" target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-gold">
            Cyberforgetech.co.za
          </a>
        </p>
      </footer>
      <HomeBottomNav />
      {!isAutoHideExcluded(path) && <ScrollArrows key={path} />}
      <CreateSheet open={desktopCreateOpen} onClose={() => setDesktopCreateOpen(false)} />
      <NewPostComposerHost />
      <VideoUploadPill />
      <Suspense fallback={null}><ChromeQueryRoute /></Suspense>
    </ChromeContext.Provider>
  );
}

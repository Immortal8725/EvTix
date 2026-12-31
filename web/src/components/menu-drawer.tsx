"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BarChart3,
  Briefcase,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Compass,
  GraduationCap,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Bell,
  PiggyBank,
  Settings,
  Store,
  Scissors,
  Sun,
  Ticket,
  Users,
  X,
  BadgeCheck,
  QrCode,
  Sparkles,
  Handshake,
  Megaphone,
  Award,
  HardHat,
  type LucideIcon,
} from "lucide-react";
import { clearSession, getToken, SESSION_EVENT, type User } from "@/lib/api";
import { fetchMyProfile, type SocialProfile } from "@/lib/social";
import { fetchMyShops } from "@/lib/shops";
import { fetchCommunities, fetchSquads } from "@/lib/social-phases";
import { modeStorageKey } from "@/lib/theme";
import {
  buildShortcuts,
  menuDrawerItemsFor,
  type MenuDrawerIcon,
  type MenuShortcut,
} from "@/lib/market-grid";

const ICONS: Record<MenuDrawerIcon, LucideIcon> = {
  dashboard: BarChart3,
  messages: MessageCircle,
  notifications: Bell,
  tickets: Ticket,
  rsvp: CalendarDays,
  shop: Store,
  service: Scissors,
  organiser: BarChart3,
  communities: Users,
  campus: GraduationCap,
  stokvels: PiggyBank,
  jobs: Briefcase,
  admin: BadgeCheck,
  scanner: QrCode,
  plans: Sparkles,
  vendor: Handshake,
  affiliate: Megaphone,
  ambassador: Award,
  crew: HardHat,
};

const SHORTCUT_FALLBACK_ICONS: Record<string, LucideIcon> = {
  "/explore": Compass,
  "/market": Store,
  "/tickets": Ticket,
  "/shops": Store,
};

/** Lets any screen (for example the Market header) open the drawer. */
export const OPEN_MENU_EVENT = "azantix:open-menu";

type Collapsible = "help" | "settings" | "subscriptions" | null;

/**
 * Azantix Slide-out Menu drawer: keeps the five everyday tabs clean by tucking deeper tools,
 * settings and support into one accessible left-hand drawer (dark + gold and light Azantix identity).
 */
export function MenuDrawerButton({ user }: { user: User | null }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState<SocialProfile | null>(null);
  const [shortcuts, setShortcuts] = useState<MenuShortcut[]>([]);
  const [expanded, setExpanded] = useState<Collapsible>(null);
  const [light, setLight] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_MENU_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_MENU_EVENT, onOpen);
  }, []);

  useEffect(() => setOpen(false), [path]);

  useEffect(() => {
    setLight(document.documentElement.getAttribute("data-theme") === "light");
  }, [open]);

  // Load the signed-in profile and real shortcuts only when the drawer opens.
  useEffect(() => {
    if (!open) return;
    if (!getToken()) {
      setProfile(null);
      setShortcuts([]);
      return;
    }
    let live = true;
    fetchMyProfile().then((p) => live && setProfile(p)).catch(() => {});
    Promise.allSettled([fetchMyShops(), fetchCommunities(), fetchSquads()]).then(([shops, communities, squads]) => {
      if (!live) return;
      const real: MenuShortcut[] = [];
      if (shops.status === "fulfilled") {
        for (const s of (shops.value.shops || []).slice(0, 2)) {
          real.push({ href: "/shops/" + encodeURIComponent(s.slug), label: s.name, imageUrl: s.logoUrl || s.coverUrl || null });
        }
      }
      if (communities.status === "fulfilled") {
        const list = communities.value.communities || [];
        for (const c of list.filter((c) => c.joined).slice(0, 2)) {
          real.push({ href: "/communities/" + encodeURIComponent(c.slug), label: c.name });
        }
      }
      if (squads.status === "fulfilled") {
        const list = squads.value.squads || [];
        for (const s of list.slice(0, 2)) real.push({ href: "/squads/" + encodeURIComponent(s.id), label: s.name });
      }
      real.push({ href: "/tickets", label: "My Tickets" });
      setShortcuts(real);
    });
    return () => {
      live = false;
    };
  }, [open]);

  // Escape closes, Tab stays inside, focus returns to the hamburger, and the page behind stops scrolling.
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>("[data-drawer-close]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = [...panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(
        (el) => el.offsetParent !== null,
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = () => setOpen(false);
  const signedIn = !!user;
  const displayName = profile?.displayName || user?.name || "Your profile";
  const items = menuDrawerItemsFor(user?.role, user?.roles);
  const shortcutList = buildShortcuts(signedIn ? shortcuts : []);

  const flipTheme = () => {
    const next = light ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    setLight(!light);
    try {
      localStorage.setItem(modeStorageKey, next);
    } catch {
      /* keep the page usable */
    }
  };

  const row = "flex min-h-12 items-center gap-3.5 rounded-xl px-2 text-[15px] font-medium text-paper hover:bg-input focus-visible:bg-input";
  const sectionBtn = "flex min-h-12 w-full items-center gap-3.5 rounded-xl px-2 text-left text-[15px] font-medium text-paper hover:bg-input";
  const subLink = "flex min-h-11 items-center rounded-xl pl-12 pr-2 text-sm text-muted hover:bg-input hover:text-paper";

  const section = (id: Exclude<Collapsible, null>, label: string, Icon: LucideIcon, links: { href: string; label: string }[]) => {
    const on = expanded === id;
    return (
      <div>
        <button type="button" aria-expanded={on} aria-controls={"az-drawer-" + id} onClick={() => setExpanded(on ? null : id)} className={sectionBtn}>
          <Icon className="size-6 shrink-0" aria-hidden="true" />
          <span className="flex-1">{label}</span>
          {on ? <ChevronUp className="size-5 text-muted" aria-hidden="true" /> : <ChevronDown className="size-5 text-muted" aria-hidden="true" />}
        </button>
        {on && (
          <div id={"az-drawer-" + id} className="pb-1">
            {links.map((l) => (
              <Link key={l.href + l.label} href={l.href} onClick={close} className={subLink}>
                {l.label}
              </Link>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label="Open menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? "az-menu-drawer" : undefined}
        onClick={() => setOpen(true)}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-paper hover:bg-input"
        data-testid="menu-drawer-button"
      >
        <Menu className="size-6" aria-hidden="true" />
      </button>

      {open && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[80]" data-testid="menu-drawer-root">
          <button
            type="button"
            aria-label="Close menu"
            tabIndex={-1}
            onClick={close}
            className="absolute inset-0 bg-black/45 backdrop-blur-sm motion-safe:animate-[fadeIn_.15s_ease-out]"
          />
          <div
            ref={panelRef}
            id="az-menu-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Azantix menu"
            className="absolute inset-y-0 left-0 flex w-[88%] max-w-sm flex-col overflow-y-auto overscroll-contain border-r border-line bg-card text-paper shadow-2xl motion-safe:animate-[slideInLeft_.2s_ease-out]"
          >
            <div className="flex items-center justify-between px-4 pb-1 pt-3">
              {/* Icon-only light/dark toggle sits right beside the Menu title (Azantix identity). */}
              <div className="flex items-center gap-1">
                <p className="text-2xl font-extrabold tracking-tight">Menu</p>
                <button
                  type="button"
                  onClick={flipTheme}
                  aria-label={light ? "Switch to dark mode" : "Switch to light mode"}
                  title={light ? "Switch to dark mode" : "Switch to light mode"}
                  data-testid="menu-theme-toggle"
                  className="inline-flex size-10 items-center justify-center rounded-full text-[var(--gold-text)] transition-colors hover:bg-input"
                >
                  {light ? <Moon className="size-5" aria-hidden="true" /> : <Sun className="size-5" aria-hidden="true" />}
                </button>
              </div>
              <button
                type="button"
                data-drawer-close
                aria-label="Close menu"
                onClick={() => {
                  close();
                  triggerRef.current?.focus();
                }}
                className="inline-flex size-10 items-center justify-center rounded-full bg-[var(--surface)] text-paper hover:text-gold"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3 px-3 pb-6">
              {/* Profile card */}
              {signedIn ? (
                <Link href="/profile" onClick={close} className="flex items-center gap-3 rounded-2xl border border-line bg-card p-3 hover:border-gold">
                  {profile?.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={profile.avatarUrl} alt="" className="size-12 shrink-0 rounded-full object-cover" />
                  ) : (
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-gold text-lg font-bold text-ink" aria-hidden="true">
                      {displayName.trim().charAt(0).toUpperCase() || "A"}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block truncate text-base font-bold">{displayName}</span>
                    <span className="block truncate text-sm text-muted">{profile?.handle ? "@" + profile.handle : "View your profile"}</span>
                  </span>
                </Link>
              ) : (
                <div className="rounded-2xl border border-line bg-card p-3">
                  <p className="text-base font-bold">Welcome to Azantix</p>
                  <p className="mt-0.5 text-sm text-muted">Sign in to see your tickets, shops and messages.</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Link href="/login" onClick={close} className="inline-flex min-h-10 items-center justify-center rounded-xl bg-action text-sm font-semibold text-action-fg hover:bg-action-hover">
                      Sign in
                    </Link>
                    <Link href="/login" onClick={close} className="inline-flex min-h-10 items-center justify-center rounded-xl border border-line bg-[var(--surface)] text-sm font-semibold text-paper hover:border-gold">
                      Create account
                    </Link>
                  </div>
                </div>
              )}

              {/* Your shortcuts */}
              <section aria-labelledby="az-drawer-shortcuts" className="rounded-2xl border border-line bg-card p-3">
                <h2 id="az-drawer-shortcuts" className="text-base font-bold">Your shortcuts</h2>
                <ul className="mt-2 grid grid-cols-4 gap-2 pb-1">
                  {shortcutList.map((s) => {
                    const Icon = SHORTCUT_FALLBACK_ICONS[s.href] || (s.href.startsWith("/communities") ? Users : s.href.startsWith("/squads") ? MessageCircle : s.href.startsWith("/shops") ? Store : CalendarDays);
                    return (
                      <li key={s.href} className="min-w-0">
                        <Link href={s.href} onClick={close} className="flex flex-col items-center gap-1.5 text-center">
                          <span className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border border-line bg-[var(--surface)] text-[var(--gold-text)]">
                            {s.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={s.imageUrl} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <Icon className="size-7" aria-hidden="true" />
                            )}
                          </span>
                          <span className="line-clamp-2 text-xs leading-tight text-paper">{s.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {/* Primary rows */}
              <nav aria-label="Menu shortcuts" className="rounded-2xl border border-line bg-card p-1.5">
                {items.map((item) => {
                  const Icon = ICONS[item.icon];
                  const on = path === item.href || path.startsWith(item.href + "/");
                  return (
                    <Link key={item.href} href={item.href} onClick={close} aria-current={on ? "page" : undefined} className={row + (on ? " bg-input font-semibold" : "")}>
                      <Icon className={"size-6 shrink-0 " + (on ? "text-[var(--gold-text)]" : "")} aria-hidden="true" />
                      {item.label}
                    </Link>
                  );
                })}
              </nav>

              {/* Collapsible footer sections, like the reference menu */}
              <div className="rounded-2xl border border-line bg-card p-1.5">
                {section("help", "Help & support", CircleHelp, [
                  { href: "/help", label: "Help centre" },
                  { href: "/support", label: "Contact support" },
                  { href: "/status", label: "System status" },
                ])}
                {section("settings", "Settings & privacy", Settings, [
                  { href: "/account/notifications", label: "Account notifications" },
                  { href: "/account/nearby-alerts", label: "Nearby alerts" },
                  { href: "/account/marketing", label: "Message preferences" },
                  { href: "/privacy", label: "Privacy notice" },
                  { href: "/terms", label: "Terms of use" },
                  { href: "/refund-policy", label: "Refund policy" },
                  { href: "/account/delete", label: "Delete my data" },
                ])}
                {section("subscriptions", "Subscriptions", BadgeCheck, [
                  { href: "/organizer/tiers", label: "Organiser plans" },
                ])}
              </div>

              {signedIn && (
                <div className="rounded-2xl border border-line bg-card p-1.5">
                  <button
                    type="button"
                    className={sectionBtn}
                    onClick={() => {
                      clearSession();
                      close();
                      window.dispatchEvent(new Event(SESSION_EVENT));
                      router.push("/");
                    }}
                  >
                    <LogOut className="size-6 shrink-0" aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

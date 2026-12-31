"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Briefcase, Compass, Home, Plus, Store, UserRound } from "lucide-react";
import { CreateSheet } from "@/components/create-sheet";
import { getToken, SESSION_EVENT } from "@/lib/api";
import { fetchMyProfile } from "@/lib/social";
import { useChromeProps } from "@/lib/use-auto-hide-chrome";

/**
 * Main navigation tabs used in the desktop header (Home, Explore, Marketplace, Event Crew, Profile).
 * Marketplace opens the Azantix Market hub at /market.
 * On phones, the bottom bar balances 4 core tabs around a central gold "+" Create button.
 */
export const HOME_TABS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/market", label: "Marketplace", icon: Store },
  { href: "/jobs", label: "Event Crew", icon: Briefcase },
  { href: "/profile", label: "Profile", icon: UserRound },
] as const;

const MOBILE_LEFT = [
  { href: "/", label: "Home", icon: Home },
  { href: "/explore", label: "Explore", icon: Compass },
] as const;

const MOBILE_RIGHT = [
  { href: "/market", label: "Market", icon: Store },
  { href: "/profile", label: "Profile", icon: UserRound },
] as const;

export function tabActive(path: string, href: string) {
  if (href === "/") return path === "/";
  if (href === "/explore") return path.startsWith("/explore") || path.startsWith("/events/") || path.startsWith("/posts");
  // The Market tab opens the /market hub; ticket resale (/resale) and shop pages live inside Market.
  if (href === "/market") {
    return path === "/market" || path.startsWith("/market/") || path === "/resale" || path.startsWith("/resale/") || path === "/shops" || path.startsWith("/shops/");
  }
  if (href === "/profile" || href === "/tickets") {
    return path === "/profile" || path.startsWith("/u/") || path.startsWith("/tickets") || path.startsWith("/account");
  }
  return path === href || path.startsWith(href + "/");
}

export function HomeBottomNav() {
  const path = usePathname();
  const chrome = useChromeProps("bottom");
  const [createOpen, setCreateOpen] = useState(false);
  const [myAvatar, setMyAvatar] = useState<string | null>(null);
  const [myName, setMyName] = useState<string>("Profile");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("create") === "1") {
        setCreateOpen(true);
      }
    }
  }, [path]);

  useEffect(() => {
    let live = true;
    const syncAvatar = () => {
      if (!getToken()) {
        if (live) {
          setMyAvatar(null);
          setMyName("Profile");
        }
        return;
      }
      fetchMyProfile()
        .then((p) => {
          if (live) {
            setMyAvatar(p.avatarUrl || null);
            setMyName(p.displayName || p.handle || "Profile");
          }
        })
        .catch(() => {});
    };
    syncAvatar();
    window.addEventListener(SESSION_EVENT, syncAvatar);
    return () => {
      live = false;
      window.removeEventListener(SESSION_EVENT, syncAvatar);
    };
  }, []);

  if (path.startsWith("/scanner") || path.startsWith("/embed")) return null;

  return (
    <>
      <nav
        {...chrome}
        aria-label="Main tabs"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card/95 text-paper backdrop-blur md:hidden"
      >
        <ul className="mx-auto flex max-w-xl items-center justify-between px-2 pb-[env(safe-area-inset-bottom)]">
          {MOBILE_LEFT.map((item) => {
            const on = tabActive(path, item.href);
            const Icon = item.icon;
            return (
              <li key={item.label} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={on ? "page" : undefined}
                  className={"flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold " + (on ? "text-gold" : "text-muted")}
                >
                  <Icon className="size-5" aria-hidden="true" />
                  {item.label}
                </Link>
              </li>
            );
          })}

          <li className="flex flex-1 items-center justify-center">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              aria-label="Create post, shop, or event"
              className="flex size-11 items-center justify-center rounded-2xl bg-gold text-ink shadow-lg transition-transform active:scale-95 hover:bg-gold-hover"
            >
              <Plus className="size-6 stroke-[2.5]" aria-hidden="true" />
            </button>
          </li>

          {MOBILE_RIGHT.map((item) => {
            const on = tabActive(path, item.href);
            const Icon = item.icon;
            const isProfile = item.href === "/profile";
            return (
              <li key={item.label} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={on ? "page" : undefined}
                  className={"flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold " + (on ? "text-gold" : "text-muted")}
                >
                  {isProfile && myAvatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={myAvatar}
                      alt={myName}
                      className={
                        "size-6 rounded-full object-cover " +
                        (on ? "ring-2 ring-gold" : "ring-1 ring-line")
                      }
                    />
                  ) : (
                    <Icon className="size-5" aria-hidden="true" />
                  )}
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <CreateSheet open={createOpen} onClose={() => setCreateOpen(false)} />
    </>
  );
}

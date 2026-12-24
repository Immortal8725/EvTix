"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Briefcase, Compass, Home, Plus, Ticket, UserRound } from "lucide-react";
import { CreateSheet } from "@/components/create-sheet";

/**
 * Main navigation tabs used in the desktop header (Home, Explore, Marketplace, Gigs, Profile).
 * On phones, the bottom bar balances 4 core tabs around a central gold "+" Create button.
 */
export const HOME_TABS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/resale", label: "Marketplace", icon: Ticket },
  { href: "/jobs", label: "Gigs", icon: Briefcase },
  { href: "/tickets", label: "Profile", icon: UserRound },
] as const;

const MOBILE_LEFT = [
  { href: "/", label: "Home", icon: Home },
  { href: "/explore", label: "Explore", icon: Compass },
] as const;

const MOBILE_RIGHT = [
  { href: "/resale", label: "Market", icon: Ticket },
  { href: "/tickets", label: "Profile", icon: UserRound },
] as const;

export function tabActive(path: string, href: string) {
  if (href === "/") return path === "/";
  if (href === "/explore") return path.startsWith("/explore") || path.startsWith("/events/") || path.startsWith("/posts") || path.startsWith("/shops");
  if (href === "/tickets") return path.startsWith("/tickets") || path.startsWith("/account");
  return path === href || path.startsWith(href + "/");
}

export function HomeBottomNav() {
  const path = usePathname();
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("create") === "1") {
        setCreateOpen(true);
      }
    }
  }, [path]);

  if (path.startsWith("/scanner") || path.startsWith("/embed")) return null;

  return (
    <>
      <nav
        aria-label="Main tabs"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-page/95 text-paper backdrop-blur md:hidden"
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
        </ul>
      </nav>
      <CreateSheet open={createOpen} onClose={() => setCreateOpen(false)} />
    </>
  );
}

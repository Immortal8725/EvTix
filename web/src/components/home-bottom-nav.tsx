"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, Compass, Home, Ticket, UserRound } from "lucide-react";

/**
 * Bottom bar on phones for every page, matching the social preview's tabs
 * (Home, Explore, Marketplace, Gigs, Profile), each mapped to a real production page.
 * There is no /profile or /account page on the site, so Profile opens My tickets.
 */
export const HOME_TABS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/resale", label: "Marketplace", icon: Ticket },
  { href: "/jobs", label: "Gigs", icon: Briefcase },
  { href: "/tickets", label: "Profile", icon: UserRound },
] as const;

export function tabActive(path: string, href: string) {
  if (href === "/") return path === "/";
  if (href === "/explore") return path.startsWith("/explore") || path.startsWith("/events/");
  if (href === "/tickets") return path.startsWith("/tickets") || path.startsWith("/account");
  return path === href || path.startsWith(href + "/");
}

export function HomeBottomNav() {
  const path = usePathname();
  if (path.startsWith("/scanner") || path.startsWith("/embed")) return null;
  return (
    <nav
      aria-label="Main tabs"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-page/95 text-paper backdrop-blur md:hidden"
    >
      <ul className="mx-auto flex max-w-xl items-stretch justify-between px-2 pb-[env(safe-area-inset-bottom)]">
        {HOME_TABS.map((item) => {
          const on = tabActive(path, item.href);
          const Icon = item.icon;
          return (
            <li key={item.label} className="flex-1">
              <Link
                href={item.href}
                aria-current={on ? "page" : undefined}
                className={"flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold " + (on ? "text-gold" : "text-muted")}
              >
                <Icon className="size-5" aria-hidden="true" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

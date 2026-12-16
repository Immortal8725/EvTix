"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, Compass, Home, Ticket, UserRound } from "lucide-react";

/**
 * Bottom bar on the home page, matching the social preview's tabs
 * (Home, Explore, Marketplace, Gigs, Profile), each mapped to a real production page.
 * There is no /profile or /account page on the site, so Profile opens My tickets,
 * which asks signed-out visitors to sign in.
 */
export const HOME_TABS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/resale", label: "Marketplace", icon: Ticket },
  { href: "/jobs", label: "Gigs", icon: Briefcase },
  { href: "/tickets", label: "Profile", icon: UserRound },
] as const;

export function HomeBottomNav() {
  const path = usePathname();
  if (path !== "/") return null;
  return (
    <nav
      aria-label="Home tabs"
      data-theme="dark"
      className="ig-home fixed inset-x-0 bottom-0 z-40 border-t border-line bg-page/95 text-paper backdrop-blur md:hidden"
    >
      <ul className="mx-auto flex max-w-xl items-stretch justify-between px-2 pb-[env(safe-area-inset-bottom)]">
        {HOME_TABS.map((item) => {
          const on = path === item.href;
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

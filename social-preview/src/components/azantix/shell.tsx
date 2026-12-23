import { Link, useRouterState } from "@tanstack/react-router";
import { Bell, Briefcase, Compass, Home, Ticket, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { AccountMenu } from "@/components/azantix/account-menu";
import { EMPTY_NOTES, hydrateAz, sessionPerson, useAz } from "@/lib/azantix/store";

const NAV = [
  { to: "/", label: "Home", icon: Home },
  { to: "/explore", label: "Explore", icon: Compass },
  { to: "/marketplace", label: "Marketplace", icon: Ticket },
  { to: "/gigs", label: "Gigs", icon: Briefcase },
  { to: "/profile", label: "Profile", icon: UserRound },
] as const;

function active(path: string, to: string) {
  if (to === "/") return path === "/";
  return path === to || path.startsWith(`${to}/`);
}

function BellLink() {
  const person = useAz(sessionPerson);
  const unread = useAz((s) => (person ? (s.notes?.[person.id] ?? EMPTY_NOTES).filter((item) => !item.read).length : 0));
  if (!person) return null;
  return (
    <Link to="/inbox" aria-label={unread ? `${unread} unread notifications` : "Notifications"} className="relative inline-flex size-11 items-center justify-center">
      <Bell className="size-5" aria-hidden="true" />
      {unread > 0 && <span className="absolute top-1 right-1 size-2 rounded-full bg-gold" />}
    </Link>
  );
}

function useReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    hydrateAz();
    if (useAz.persist?.hasHydrated()) setReady(true);
    return useAz.persist?.onFinishHydration(() => setReady(true));
  }, []);
  return ready;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const ready = useReady();

  if (!ready) {
    return <div className="min-h-dvh bg-bg" />;
  }

  return (
    <div className="min-h-dvh bg-bg text-fg">
      <div className="mx-auto flex min-h-dvh w-full max-w-6xl">
        <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-line px-4 py-6 md:flex">
          <Link to="/" className="flex items-center gap-2 px-3">
            <img src="/azantix-brand-icon.svg" alt="" className="size-9" />
            <span className="font-display text-3xl tracking-tight">Azantix</span>
          </Link>
          <p className="mt-1 px-3 text-sm text-muted">Events, tickets, and crew.</p>
          <nav className="mt-8 flex flex-col gap-1" aria-label="Primary">
            {NAV.map((item) => {
              const on = active(path, item.to);
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={on ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-3 rounded-full px-3 text-sm font-semibold ${
                    on ? "bg-gold text-ink" : "text-fg hover:bg-raised"
                  }`}
                >
                  <Icon className="size-5" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="mt-auto flex items-center gap-1 px-1">
            <BellLink />
            <AccountMenu placement="up" />
          </div>
        </aside>

        <div className="min-w-0 flex-1 pb-20 md:pb-8">
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/90 px-4 py-3 backdrop-blur md:hidden">
            <Link to="/" className="flex items-center gap-2 font-display text-2xl">
              <img src="/azantix-brand-icon.svg" alt="" className="size-8" />
              Azantix
            </Link>
            <div className="flex items-center">
              <BellLink />
              <AccountMenu placement="down" />
            </div>
          </header>
          <div className="mx-auto w-full max-w-xl">{children}</div>
        </div>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur md:hidden"
        aria-label="Primary"
      >
        <ul className="mx-auto flex max-w-xl items-stretch justify-between px-2 pb-[env(safe-area-inset-bottom)]">
          {NAV.map((item) => {
            const on = active(path, item.to);
            const Icon = item.icon;
            return (
              <li key={item.to} className="flex-1">
                <Link
                  to={item.to}
                  aria-current={on ? "page" : undefined}
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                    on ? "text-gold" : "text-muted"
                  }`}
                >
                  <Icon className="size-5" aria-hidden="true" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

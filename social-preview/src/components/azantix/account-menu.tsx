import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { ROLE_HOME, ROLE_LABEL, sessionPerson, useAz, type AccountRole } from "@/lib/azantix/store";

export function AccountMenu({ placement }: { placement: "up" | "down" }) {
  const person = useAz(sessionPerson);
  const signOut = useAz((s) => s.switchRole);
  const leave = useAz((s) => s.signOut);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) {
        setOpen(false);
        setPicking(false);
      }
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setPicking(false);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  if (!person) {
    return (
      <Link to="/login" className="inline-flex min-h-11 items-center rounded-full bg-gold px-4 text-sm font-semibold text-ink">
        Sign in
      </Link>
    );
  }

  const pick = (role: AccountRole) => {
    if (!person.roles.includes(role)) return;
    signOut(role);
    setPicking(false);
    setOpen(false);
    void navigate({ to: ROLE_HOME[role] });
  };

  const go = () => setOpen(false);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-gold hover:bg-raised"
        onClick={() => setOpen((v) => !v)}
      >
        Account
      </button>
      {open && (
        <div
          id={listId}
          className={`absolute z-50 max-h-[70dvh] w-64 overflow-y-auto rounded-2xl border border-line bg-surface p-2 shadow-xl ${
            placement === "up" ? "bottom-full left-0 mb-2" : "top-full right-0 mt-2"
          }`}
        >
          <p className="px-3 py-2 text-sm font-semibold">{person.name}</p>
          <p className="px-3 text-sm text-muted">
            Using: <span className="font-semibold text-fg">{ROLE_LABEL[person.activeRole]}</span>
          </p>
          {person.roles.length > 1 && (
            <button
              type="button"
              aria-expanded={picking}
              className="mt-2 flex min-h-11 w-full items-center justify-between rounded-xl bg-gold px-3 text-sm font-semibold text-ink"
              onClick={() => setPicking((v) => !v)}
            >
              Switch role
              <span aria-hidden="true">{picking ? "−" : "+"}</span>
            </button>
          )}
          {picking && (
            <ul aria-label="Switch role" className="mt-1">
              {person.roles.map((role) => (
                <li key={role}>
                  <button
                    type="button"
                    aria-current={role === person.activeRole ? "true" : undefined}
                    className="flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-left text-sm hover:bg-raised"
                    onClick={() => pick(role)}
                  >
                    <span>{ROLE_LABEL[role]}</span>
                    {role === person.activeRole && <span className="text-xs text-muted">Current</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {(person.roles.includes("organizer") || person.superAdmin) && (
            <Link to="/plan" onClick={go} className="flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-raised">
              Where to play
            </Link>
          )}
          <Link to="/inbox" onClick={go} className="flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-raised">
            Notifications
          </Link>
          <Link to="/profiles" onClick={go} className="flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-raised">
            Profiles
          </Link>
          <Link to="/applications" onClick={go} className="flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-raised">
            Ask for a role
          </Link>
          <Link to="/vendors" onClick={go} className="flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-raised">
            Vendors
          </Link>
          {(person.roles.includes("scanner") || person.superAdmin) && (
            <Link to="/gate" onClick={go} className="flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-raised">
              Gate
            </Link>
          )}
          {person.superAdmin && (
            <Link to="/admin" onClick={go} className="flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-raised">
              Superadmin desk
            </Link>
          )}
          <button
            type="button"
            className="flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm hover:bg-raised"
            onClick={() => {
              leave();
              setOpen(false);
              void navigate({ to: "/" });
            }}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, roleLabel, setSession, type AuthResult, type User } from "@/lib/api";
import { canSwitch, heldRoles, landingFor } from "@/lib/roles";

/** "Using: <Role>" with a list of the roles this person holds. Hidden when there is only one. */
export function RoleSwitcher({ user, onSwitched, compact = false }: { user: User; onSwitched: (u: User) => void; compact?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  if (!canSwitch(user)) return null;
  const roles = heldRoles(user);

  const pick = async (role: string) => {
    if (role === user.role) {
      setOpen(false);
      return;
    }
    setBusy(role);
    try {
      const res = await api<AuthResult>("/api/v1/users/role", { method: "POST", body: JSON.stringify({ role }) });
      setSession(res.accessToken, res.user);
      onSwitched(res.user);
      setOpen(false);
      toast.success(`Now using ${roleLabel(role)}`);
      router.push(landingFor(role));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't switch role. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={compact ? "relative" : "rounded-2xl border border-line bg-card p-3"}>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((v) => !v)}
        className={
          compact
            ? "flex items-center gap-1 whitespace-nowrap rounded-full border border-line px-3 py-1.5 text-sm hover:border-gold"
            : "flex w-full items-center justify-between gap-3 text-left"
        }
      >
        <span>
          <span className="text-muted">Using: </span>
          <span className="font-semibold">{roleLabel(user.role)}</span>
        </span>
        <span className={compact ? "text-muted" : "rounded-full bg-gold px-3 py-1 text-xs font-semibold text-ink"}>
          {compact ? "▾" : open ? "Close" : "Switch role"}
        </span>
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label="Switch role"
          className={
            compact
              ? "absolute right-0 z-40 mt-2 w-56 rounded-2xl border border-line bg-card p-2 shadow-lg"
              : "mt-3 grid gap-1"
          }
        >
          {compact && <li className="px-3 pb-1 pt-1 text-xs text-muted">Switch role</li>}
          {roles.map((r) => (
            <li key={r}>
              <button
                type="button"
                role="option"
                aria-selected={r === user.role}
                disabled={!!busy}
                onClick={() => pick(r)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm ${
                  r === user.role ? "bg-gold/15 font-semibold" : "hover:bg-gold/10"
                }`}
              >
                <span>{roleLabel(r)}</span>
                <span className="text-xs text-muted">{busy === r ? "Switching…" : r === user.role ? "Current" : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

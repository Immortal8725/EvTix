import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/azantix/shell";
import { ROLE_HOME, useAz } from "@/lib/azantix/store";

export const Route = createFileRoute("/login")({ component: LoginPage });

function LoginPage() {
  const signIn = useAz((s) => s.signIn);
  const error = useAz((s) => s.authError);
  const signedIn = useAz((s) => s.signedIn !== false && !!s.sessionId);
  const role = useAz((s) => s.activeRole ?? "buyer");
  const navigate = useNavigate();
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [name, setName] = useState("");

  return (
    <Shell>
      <form
        className="space-y-4 px-4 py-5"
        onSubmit={(event) => {
          event.preventDefault();
          signIn(phone, pin, name);
          const next = useAz.getState();
          if (next.signedIn && next.sessionId) void navigate({ to: ROLE_HOME[next.activeRole] });
        }}
      >
        <div>
          <p className="text-xs font-semibold tracking-widest text-gold uppercase">Account</p>
          <h1 className="font-display text-4xl">Sign in</h1>
          <p className="mt-1 text-sm text-muted">
            One number, many roles. Superadmin on this device: 0820000001, pin 1234.
          </p>
        </div>
        <label className="block text-sm">
          Phone
          <input
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            inputMode="tel"
            autoComplete="tel"
            required
            className="mt-1 min-h-11 w-full rounded-xl border border-line bg-raised px-3"
          />
        </label>
        <label className="block text-sm">
          Pin
          <input
            value={pin}
            onChange={(event) => setPin(event.target.value)}
            inputMode="numeric"
            autoComplete="current-password"
            required
            className="mt-1 min-h-11 w-full rounded-xl border border-line bg-raised px-3"
          />
        </label>
        <label className="block text-sm">
          Name, if this number is new
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
            className="mt-1 min-h-11 w-full rounded-xl border border-line bg-raised px-3"
          />
        </label>
        {error && <p className="text-sm text-gold">{error}</p>}
        {signedIn && <p className="text-sm text-muted">You are already signed in as {role}.</p>}
        <button type="submit" className="min-h-12 w-full rounded-full bg-gold text-sm font-semibold text-ink">
          Continue
        </button>
      </form>
    </Shell>
  );
}

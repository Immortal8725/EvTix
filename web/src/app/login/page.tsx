"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  api,
  getReferral,
  homeForRole,
  roleLabel,
  safeNext,
  setSession,
  type AuthResult,
  type User,
} from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";

type Step = "phone" | "otp" | "register" | "roles";

/**
 * Sign in or register. The website offers the SMS code or the 6-digit passcode;
 * fingerprint / face unlock lives in the phone app. A new number registers once
 * (full name required), then a number with more than one granted role picks one.
 */
export default function LoginPage() {
  const router = useRouter();
  const [method, setMethod] = useState<"sms" | "passcode">("sms");
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [passcode, setPasscode] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function finish(u: User) {
    const roles = u.roles ?? [u.role];
    if (roles.length > 1) {
      setStep("roles");
      return;
    }
    toast.success("You’re in");
    router.push(safeNext(new URLSearchParams(window.location.search).get("next")));
  }

  function adopt(res: AuthResult) {
    setSession(res.accessToken, res.user);
    setUser(res.user);
    if (res.needsRegistration || res.user.registered === false) {
      setStep("register");
      return;
    }
    finish(res.user);
  }

  const requestOtp = () =>
    run(async () => {
      await api("/api/v1/auth/otp/request", { method: "POST", body: JSON.stringify({ phone }) });
      setStep("otp");
      toast.success("If this number can take SMS, a code is on the way");
    });

  const verify = () =>
    run(async () => {
      adopt(
        await api<AuthResult>("/api/v1/auth/otp/verify", {
          method: "POST",
          body: JSON.stringify({ phone, otp, referralCode: getReferral() }),
        }),
      );
    });

  const withPasscode = () =>
    run(async () => {
      adopt(await api<AuthResult>("/api/v1/auth/passcode/login", { method: "POST", body: JSON.stringify({ phone, passcode }) }));
    });

  const register = () =>
    run(async () => {
      if (!fullName.trim().includes(" ")) throw new Error("Enter your full name: first name and surname.");
      const res = await api<AuthResult>("/api/v1/users/register", {
        method: "POST",
        body: JSON.stringify({ fullName, email: email || undefined, idNumber: idNumber || undefined }),
      });
      setSession(res.accessToken, res.user);
      setUser(res.user);
      toast.success("Welcome to Azantix. You can set a passcode on your account page.");
      finish(res.user);
    });

  const pick = (role: string) =>
    run(async () => {
      const res = await api<AuthResult>("/api/v1/users/role", { method: "POST", body: JSON.stringify({ role }) });
      setSession(res.accessToken, res.user);
      toast.success(`Signed in as ${roleLabel(role)}`);
      router.push(role === "buyer" ? safeNext(new URLSearchParams(window.location.search).get("next")) : homeForRole(role));
    });

  if (step === "register") {
    return (
      <div className="mx-auto max-w-md space-y-6">
        <p className="text-xs font-bold uppercase tracking-widest text-gold">Register</p>
        <h1 className="font-display text-4xl">Welcome to Azantix</h1>
        <p className="text-muted">Your number {user?.phone} is verified. Your full name stays linked to this number.</p>
        <div className="card space-y-4 p-5">
          <Field label="Full name (required)">
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" placeholder="First name and surname" />
          </Field>
          <Field label="Email (optional)">
            <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" />
          </Field>
          <Field label="SA ID or passport number (optional)">
            <Input value={idNumber} onChange={(e) => setIdNumber(e.target.value)} />
          </Field>
          <p className="text-sm text-paper/70">
            Stored encrypted under POPIA. Only used to verify age-restricted tickets and disputes. We only ever show the last 3 characters.
          </p>
          <Button disabled={busy} onClick={register} className="w-full">
            Create my account
          </Button>
        </div>
      </div>
    );
  }

  if (step === "roles") {
    const roles = user?.roles ?? ["buyer"];
    return (
      <div className="mx-auto max-w-md space-y-6">
        <h1 className="font-display text-4xl">How are you using Azantix today?</h1>
        <p className="text-muted">One number, {roles.length} roles. Only roles a super admin has granted to you are shown.</p>
        <div className="space-y-3">
          {roles.map((r) => (
            <button
              key={r}
              disabled={busy}
              onClick={() => pick(r)}
              className={`card flex w-full items-center justify-between p-4 text-left hover:border-gold ${r === user?.role ? "border-gold" : ""}`}
            >
              <span className="font-semibold">{roleLabel(r)}</span>
              {r === user?.role ? <span className="text-xs font-bold text-gold">CURRENT</span> : <span aria-hidden>›</span>}
            </button>
          ))}
        </div>
      </div>
    );
  }

  const sms = method === "sms";
  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="font-display text-4xl">Sign in or register with your phone</h1>
      <p className="text-muted">
        New here? Your number and an SMS code create your account. Registered? Use the SMS code or your 6-digit passcode.
      </p>
      <Reason />
      <div className="card space-y-4 p-5">
        <div role="tablist" className="grid grid-cols-2 gap-2">
          {(["sms", "passcode"] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={method === m}
              onClick={() => setMethod(m)}
              className={`rounded-full border px-3 py-2 text-sm font-semibold ${method === m ? "border-gold bg-gold text-ink" : "border-line"}`}
            >
              {m === "sms" ? "SMS code" : "Passcode"}
            </button>
          ))}
        </div>
        <Field label="Mobile number">
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08X XXX XXXX" autoComplete="tel" />
        </Field>
        {sms && step === "otp" && (
          <Field label="One-time code">
            <Input value={otp} onChange={(e) => setOtp(e.target.value)} inputMode="numeric" autoComplete="one-time-code" />
          </Field>
        )}
        {!sms && (
          <Field label="6-digit passcode">
            <Input
              value={passcode}
              onChange={(e) => setPasscode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
            />
          </Field>
        )}
        <Button disabled={busy} onClick={!sms ? withPasscode : step === "phone" ? requestOtp : verify} className="w-full">
          {!sms ? "Sign in" : step === "phone" ? "Send code" : "Verify and continue"}
        </Button>
        {!sms && <p className="text-sm text-paper/70">Five wrong tries locks the passcode for 30 minutes. The SMS code always works.</p>}
      </div>
      <p className="text-sm text-paper/70">
        Are you an artist? <Link href="/artist/start" className="text-gold hover:underline">Create or manage your artist profile</Link>.
      </p>
      <p className="text-sm text-paper/70">
        <Link href="/privacy" className="text-gold hover:underline">
          Privacy notice
        </Link>
      </p>
    </div>
  );
}

function Reason() {
  const [reason, setReason] = useState("");
  useEffect(() => {
    setReason(new URLSearchParams(window.location.search).get("reason") || "");
  }, []);
  if (reason === "interest") {
    return <p className="text-sm text-gold">Save it and get one reminder. Interest stays a count, never a name.</p>;
  }
  if (reason === "follow") {
    return <p className="text-sm text-gold">Follow stays in the app. WhatsApp only if you opt in separately.</p>;
  }
  return null;
}

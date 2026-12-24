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
import { AzantixMark } from "@/components/azantix-mark";

import type React from "react";

type Step = "phone" | "otp" | "register" | "roles";

/** Azantix identity sign-in frame: the mark in a gold story ring, a short title and a quiet line under it, like an app sign-in. */
function SignInFrame({ title, intro, children, footer }: { title: string; intro?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-sm pb-6 pt-4 sm:pt-10">
      <div className="rounded-2xl border border-line bg-card px-6 pb-6 pt-8 sm:px-8">
        <div className="flex flex-col items-center text-center">
          <span className="flex size-20 items-center justify-center rounded-full bg-gold p-0.5" aria-hidden="true">
            <span className="flex size-full items-center justify-center rounded-full border-2 border-[var(--card-bg)] bg-input text-paper">
              <AzantixMark />
            </span>
          </span>
          <h1 className="mt-4 font-display text-3xl text-paper">{title}</h1>
          {intro && <p className="mt-2 text-sm text-muted">{intro}</p>}
        </div>
        <div className="mt-6 space-y-4">{children}</div>
      </div>
      {footer && <div className="mt-3 space-y-2 rounded-2xl border border-line bg-card px-6 py-4 text-center text-sm text-muted">{footer}</div>}
    </div>
  );
}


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
      <SignInFrame title="Welcome to Azantix" intro={<>Your number {user?.phone} is verified. Your full name stays linked to this number.</>}>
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
        <Button disabled={busy} onClick={register} className="w-full !rounded-lg">
          Create my account
        </Button>
      </SignInFrame>
    );
  }

  if (step === "roles") {
    const roles = user?.roles ?? ["buyer"];
    return (
      <SignInFrame title="How are you using Azantix today?" intro={<>One number, {roles.length} roles. Only roles a super admin has granted to you are shown.</>}>
        <div className="space-y-2">
          {roles.map((r) => (
            <button
              key={r}
              disabled={busy}
              onClick={() => pick(r)}
              className={`flex min-h-12 w-full items-center justify-between rounded-xl border bg-[var(--surface)] px-4 py-3 text-left hover:border-gold ${r === user?.role ? "border-gold" : "border-line"}`}
            >
              <span className="font-semibold">{roleLabel(r)}</span>
              {r === user?.role ? <span className="text-xs font-bold text-gold">CURRENT</span> : <span aria-hidden>›</span>}
            </button>
          ))}
        </div>
      </SignInFrame>
    );
  }

  const sms = method === "sms";
  return (
    <SignInFrame
      title="Sign in or register"
      intro="New here? Your number and an SMS code create your account. Registered? Use the SMS code or your 6-digit passcode."
      footer={
        <>
          <p>
            Are you an artist? <Link href="/artist/start" className="font-semibold text-gold hover:underline">Create or manage your artist profile</Link>.
          </p>
          <p>
            <Link href="/privacy" className="text-gold hover:underline">
              Privacy notice
            </Link>
          </p>
        </>
      }
    >
      <Reason />
      <div role="tablist" className="grid grid-cols-2 border-b border-line">
        {(["sms", "passcode"] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={method === m}
            onClick={() => setMethod(m)}
            className={`min-h-11 border-b-2 text-sm font-semibold ${method === m ? "border-paper text-paper" : "border-transparent text-muted"}`}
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
      <Button disabled={busy} onClick={!sms ? withPasscode : step === "phone" ? requestOtp : verify} className="w-full !rounded-lg">
        {!sms ? "Sign in" : step === "phone" ? "Send code" : "Verify and continue"}
      </Button>
      {!sms && <p className="text-sm text-paper/70">Five wrong tries locks the passcode for 30 minutes. The SMS code always works.</p>}
    </SignInFrame>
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

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getReferral, safeNext, setSession, type User } from "@/lib/api";
import { AxMark } from "@/components/brand-mark";
import { Button, Field, Input } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [busy, setBusy] = useState(false);

  async function requestOtp() {
    setBusy(true);
    try {
      await api("/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ phone }),
      });
      setStep("otp");
      toast.success("If this number can take SMS, a code is on the way");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true);
    try {
      const res = await api<{ accessToken: string; user: User }>("/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({ phone, otp, firstName, lastName, referralCode: getReferral() }),
      });
      setSession(res.accessToken, res.user);
      toast.success("You’re in");
      const next = safeNext(new URLSearchParams(window.location.search).get("next"));
      router.push(next);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="flex items-center gap-3">
        <AxMark className="h-12 w-12" title="Azantix" />
        <div>
          <p className="font-display text-2xl tracking-[0.22em]">AZANTIX</p>
          <p className="text-[10px] tracking-[0.28em] text-gold">ACCESS, ELEVATED.</p>
        </div>
      </div>
      <h1 className="font-display text-4xl">Sign in with your phone</h1>
      <p className="text-champagne">
        South African mobile numbers. We text a one-time code. It expires in 5 minutes and is never shown here.
      </p>
      <Reason />
      <div className="card space-y-4 p-5">
        <Field label="Mobile number">
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08X XXX XXXX" autoComplete="tel" />
        </Field>
        {step === "otp" && (
          <>
            <Field label="One-time code">
              <Input value={otp} onChange={(e) => setOtp(e.target.value)} inputMode="numeric" autoComplete="one-time-code" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="First name">
                <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
              </Field>
              <Field label="Last name">
                <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
              </Field>
            </div>
          </>
        )}
        <Button disabled={busy} onClick={step === "phone" ? requestOtp : verify} className="w-full">
          {step === "phone" ? "Send code" : "Verify and enter"}
        </Button>
      </div>
      <p className="text-sm text-paper/55">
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

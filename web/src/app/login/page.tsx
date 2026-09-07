"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, getReferral, setSession, type User } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState("0822222222");
  const [otp, setOtp] = useState("123456");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [busy, setBusy] = useState(false);

  async function requestOtp() {
    setBusy(true);
    try {
      const res = await api<{ demoOtp?: string; hint?: string }>("/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ phone }),
      });
      setStep("otp");
      toast.success(res.hint || "OTP sent");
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
      router.push("/");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="font-display text-4xl">Sign in with your phone</h1>
      <p className="text-paper/65">SA numbers only. Demo OTP is always 123456.</p>
      <div className="card space-y-4 p-5">
        <Field label="Mobile number">
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0821234567" />
        </Field>
        {step === "otp" && (
          <>
            <Field label="OTP">
              <Input value={otp} onChange={(e) => setOtp(e.target.value)} />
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
          {step === "phone" ? "Send OTP" : "Verify and enter"}
        </Button>
      </div>
      <div className="text-sm text-paper/55">
        Demo accounts — OTP 123456
        <ul className="mt-2 space-y-1">
          <li>0822222222 buyer (Thabo, already has a ticket)</li>
          <li>0821111111 organiser (Nomsa Live)</li>
          <li>0820000000 admin</li>
          <li>0823333333 gate staff · PIN 123456</li>
        </ul>
      </div>
    </div>
  );
}

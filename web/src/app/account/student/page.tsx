"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button, Field, Input, Select } from "@/components/ui";

type Profile = {
  institutions: string[];
  saved: boolean;
  phoneVerified: boolean;
  studentNumber?: string;
  institution?: string;
  uniEmail?: string;
  emailVerified?: boolean;
};

/** Save-once student details, reused on every free ticket and register. POPIA: minimal fields, explicit consent. */
export default function StudentProfilePage() {
  const [p, setP] = useState<Profile | null>(null);
  const [studentNumber, setNumber] = useState("");
  const [institution, setInstitution] = useState("");
  const [uniEmail, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);

  async function load() {
    try {
      const d = await api<Profile>("/api/v1/me/student-profile");
      setP(d);
      setNumber(d.studentNumber ?? "");
      setInstitution(d.institution ?? "");
      setEmail(d.uniEmail ?? "");
      setConsent(d.saved);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  useEffect(() => {
    load();
  }, []);

  if (!p) return <p className="text-sm text-paper/70">Loading…</p>;

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Campus</p>
        <h1 className="font-display text-4xl">My student details</h1>
        <p className="mt-1 text-sm text-paper/70">
          Save these once. When you claim a free campus ticket or sign a register, Azantix fills them in for you.
        </p>
      </div>
      <form
        className="card space-y-4 p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            setP(await api<Profile>("/api/v1/me/student-profile", {
              method: "PUT",
              body: JSON.stringify({ studentNumber, institution, uniEmail, consent }),
            }));
            toast.success("Saved");
          } catch (err) {
            toast.error((err as Error).message);
          }
        }}
      >
        <Field label="University or college">
          <Select value={institution} onChange={(e) => setInstitution(e.target.value)} required>
            <option value="">Choose…</option>
            {p.institutions.map((i) => <option key={i}>{i}</option>)}
          </Select>
        </Field>
        <Field label="Student number">
          <Input value={studentNumber} onChange={(e) => setNumber(e.target.value)} required inputMode="text" autoComplete="off" />
        </Field>
        <Field label="University email (optional)">
          <Input type="email" value={uniEmail} onChange={(e) => setEmail(e.target.value)} placeholder="name@students.wits.ac.za" />
        </Field>
        <p className="text-xs text-paper/70">
          {p.phoneVerified ? "✔ Your phone number is verified (you signed in with a code)." : "Sign in with your phone to verify it."}
          {p.uniEmail && (p.emailVerified ? " ✔ University email verified." : " University email not verified yet.")}
        </p>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            I agree that organisers of events I RSVP to can see my name, student number and institution on their attendance
            register, and when and how I checked in. If I share my location at check-in, it&apos;s only used to flag scans far
            from the venue and the exact point is deleted after 30 days.
          </span>
        </label>
        <Button disabled={!consent}>Save</Button>
      </form>

      {p.saved && p.uniEmail && !p.emailVerified && (
        <div className="card space-y-3 p-5">
          <p className="text-sm">Verify your university email with a one-time code.</p>
          {!sent ? (
            <Button
              variant="ghost"
              onClick={async () => {
                try {
                  const r = await api<{ message: string }>("/api/v1/users/campus", {
                    method: "POST",
                    body: JSON.stringify({ email: p.uniEmail }),
                  });
                  toast.success(r.message);
                  setSent(true);
                } catch (err) {
                  toast.error((err as Error).message);
                }
              }}
            >
              Send code
            </Button>
          ) : (
            <div className="flex gap-2">
              <Input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" placeholder="Code" />
              <Button
                onClick={async () => {
                  try {
                    await api("/api/v1/users/campus/verify", { method: "POST", body: JSON.stringify({ code }) });
                    toast.success("Email verified");
                    load();
                  } catch (err) {
                    toast.error((err as Error).message);
                  }
                }}
              >
                Verify
              </Button>
            </div>
          )}
        </div>
      )}

      {p.saved && (
        <button
          className="text-xs text-paper/70 underline"
          onClick={async () => {
            if (!confirm("Delete your student details and any linked student card?")) return;
            await api("/api/v1/me/student-profile", { method: "DELETE" });
            toast.success("Deleted");
            load();
          }}
        >
          Delete my student details
        </button>
      )}
    </div>
  );
}

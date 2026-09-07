"use client";

import { useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";
import Link from "next/link";

export default function CampusPage() {
  const [email, setEmail] = useState("thabo.mokoena@students.wits.ac.za");
  const [campus, setCampus] = useState("Wits");
  if (!getToken()) {
    return (
      <p>
        <Link href="/login" className="text-gold">Sign in</Link> then verify your .ac.za email.
      </p>
    );
  }
  return (
    <div className="mx-auto max-w-lg space-y-5">
      <p className="text-xs uppercase tracking-[0.2em] text-gold">Affiliations</p>
      <h1 className="font-display text-5xl">Campus gate</h1>
      <p className="text-paper/65">
        Student GA is gated to verified .ac.za addresses. Demo verification is instant — live would send a magic link to the campus inbox.
      </p>
      <form
        className="card space-y-3 p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const r = await api<{ campus: string }>(`/api/v1/users/campus`, {
              method: "POST",
              body: JSON.stringify({ email, campus }),
            });
            toast.success(`Verified for ${r.campus}`);
          } catch (err) {
            toast.error((err as Error).message);
          }
        }}
      >
        <Field label=".ac.za email">
          <Input value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Campus">
          <Input value={campus} onChange={(e) => setCampus(e.target.value)} />
        </Field>
        <Button>Verify student card</Button>
      </form>
    </div>
  );
}

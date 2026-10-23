"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { Button, Field, Textarea } from "@/components/ui";

function Claim() {
  const { id } = useParams<{ id: string }>();
  const name = useSearchParams().get("name") || "this artist";
  const [note, setNote] = useState("");
  const [done, setDone] = useState(false);
  if (!getToken())
    return <p><Link href={`/login?next=/claim/artist/${id}`} className="text-gold underline">Sign in</Link> to claim {name}.</p>;
  if (done) return <p>Thanks. An Azantix admin will check your claim and you&apos;ll get a notification once it&apos;s verified.</p>;
  return (
    <form
      className="max-w-xl space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api(`/api/v1/artists/${id}/claim`, { method: "POST", body: JSON.stringify({ note }) });
          setDone(true);
        } catch (err) {
          toast.error((err as Error).message);
        }
      }}
    >
      <h1 className="font-display text-4xl">Claim {name}</h1>
      <p className="text-sm text-muted">
        Tell us how we can confirm it&apos;s you: an official social account we can message, your management&apos;s email, or a booking agent.
        Verified artists get a badge and manage their own page.
      </p>
      <Field label="How can we verify you?">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} minLength={10} maxLength={500} required rows={5} />
      </Field>
      <Button type="submit">Send claim</Button>
    </form>
  );
}

export default function ClaimArtistPage() {
  return <Suspense><Claim /></Suspense>;
}

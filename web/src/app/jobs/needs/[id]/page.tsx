"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar } from "@/lib/api";
import { crewLabel } from "@/lib/crew";
import { Button, Field, Input } from "@/components/ui";

type ResponseRow = {
  id: string;
  name: string;
  city: string;
  kind: string;
  amount?: number;
  note: string;
  status: string;
};

type Need = {
  id: string;
  eventTitle: string;
  city: string;
  role: string;
  shift: string;
  headcount: number;
  filled: number;
  rate: number;
  note: string;
  status: string;
  responses: ResponseRow[];
};

export default function CrewNeedPage() {
  const { id } = useParams<{ id: string }>();
  const [need, setNeed] = useState<Need | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [signedIn, setSignedIn] = useState(false);

  async function load() {
    const data = await api<Need>(`/api/v1/crew/needs/${id}`);
    setNeed(data);
    if (!amount) setAmount(String(data.rate ?? ""));
  }

  useEffect(() => {
    setSignedIn(!!getToken());
    load().catch((e) => toast.error(e.message));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per id; load/send only read state
  }, [id]);

  if (!need) return <p>Loading call…</p>;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <p className="text-xs uppercase text-gold">
        {crewLabel(need.role)} · {crewLabel(need.shift)} · Azantix crew
      </p>
      <h1 className="font-display text-4xl">{need.eventTitle}</h1>
      <p className="text-paper/70">{need.city}{need.note ? ` · ${need.note}` : ""}</p>
      <p>
        Offered {zar(need.rate)} · {need.filled}/{need.headcount} booked · {need.status}
      </p>
      <div className="card space-y-2 p-5">
        <h2 className="font-display text-2xl">Bids and interest</h2>
        {need.responses.map((response) => (
          <div key={response.id} className="border-b border-[var(--line)] py-2 text-sm">
            {response.name} · {response.city} · {response.kind === "bid" && response.amount != null ? zar(response.amount) : "Interest"} · {response.status}
            {response.note && <span className="block text-xs text-paper/70">{response.note}</span>}
          </div>
        ))}
        {!need.responses.length && <p className="text-sm text-paper/70">No one has answered this call yet.</p>}
      </div>
      {need.status === "open" && !signedIn && (
        <p className="text-sm text-paper/70">
          <Link href="/login" className="text-gold">Sign in</Link> to bid or show interest. New to the roster?{" "}
          <Link href="/jobs/register" className="text-gold">Register as Azantix crew</Link>.
        </p>
      )}
      {need.status === "open" && signedIn && (
        <div className="grid gap-4 md:grid-cols-2">
          <form
            className="card space-y-3 p-5"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api(`/api/v1/crew/needs/${id}/bids`, {
                  method: "POST",
                  body: JSON.stringify({ amount, note }),
                });
                toast.success("Bid in");
                load();
              } catch (err) {
                toast.error((err as Error).message);
              }
            }}
          >
            <h2 className="font-display text-2xl">Bid</h2>
            <Field label="Your rate ZAR">
              <Input value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field label="Note">
              <Input value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <Button>Submit bid</Button>
          </form>
          <form
            className="card space-y-3 p-5"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api(`/api/v1/crew/needs/${id}/interest`, {
                  method: "POST",
                  body: JSON.stringify({ note }),
                });
                toast.success("Interest noted");
                load();
              } catch (err) {
                toast.error((err as Error).message);
              }
            }}
          >
            <h2 className="font-display text-2xl">Show interest</h2>
            <p className="text-sm text-paper/70">You’ll take the offered {zar(need.rate)}.</p>
            <Field label="Note">
              <Input value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <Button variant="ghost">I’m interested</Button>
          </form>
        </div>
      )}
    </div>
  );
}

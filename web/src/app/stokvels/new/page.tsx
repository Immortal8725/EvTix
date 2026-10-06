"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, money, safeNext } from "@/lib/api";
import { Button, Field, Input, Select } from "@/components/ui";
import Link from "next/link";

type Event = {
  id: string;
  title: string;
  slug: string;
  currency?: string;
  feeAbsorbed?: boolean;
  ticketTypes: { id: string; name: string; price: number }[];
};

function NewPool() {
  const params = useSearchParams();
  const router = useRouter();
  const slug = params.get("event") || "";
  const [event, setEvent] = useState<Event | null>(null);
  const [name, setName] = useState("");
  const [typeId, setTypeId] = useState("");
  const [count, setCount] = useState("4");

  useEffect(() => {
    if (!slug) return;
    api<Event>(`/api/v1/events/${slug}`).then((row) => {
      setEvent(row);
      setName(`${row.title} stokvel`);
      if (row.ticketTypes[0]) setTypeId(row.ticketTypes[0].id);
    }).catch((e) => toast.error(e.message));
  }, [slug]);

  if (!getToken()) {
    return (
      <p>
        <Link href={`/login?next=${encodeURIComponent(safeNext(`/stokvels/new?event=${slug}`))}`} className="text-gold">Sign in</Link> to start a pool.
      </p>
    );
  }

  const type = event?.ticketTypes.find((t) => t.id === typeId);
  const tickets = Math.max(1, Number(count) || 1);
  const face = (type?.price || 0) * tickets;
  const target = event?.feeAbsorbed || face === 0 ? face : face * 1.03 + 3.5 * tickets;

  return (
    <form
      className="mx-auto max-w-lg space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          const pool = await api<{ id: string }>("/api/v1/stokvels", {
            method: "POST",
            body: JSON.stringify({ name, ticketTypeId: typeId, targetTickets: tickets }),
          });
          router.push(`/stokvels/${pool.id}`);
        } catch (err) {
          toast.error((err as Error).message);
        }
      }}
    >
      <h1 className="font-display text-4xl">Start a stokvel</h1>
      {event && <p className="text-[#d9cbb6]">For {event.title}. The target includes the fee.</p>}
      {!slug && <p className="text-[#d9cbb6]">Open this from an event to pre-fill the show.</p>}
      <Field label="Pool name">
        <Input value={name} onChange={(e) => setName(e.target.value)} required />
      </Field>
      <Field label="Ticket">
        <Select value={typeId} onChange={(e) => setTypeId(e.target.value)}>
          {(event?.ticketTypes || []).map((t) => (
            <option key={t.id} value={t.id}>{t.name} · {money(t.price, event?.currency || "ZAR")}</option>
          ))}
        </Select>
      </Field>
      <Field label="Tickets to save for">
        <Input value={count} onChange={(e) => setCount(e.target.value)} inputMode="numeric" />
      </Field>
      <p className="text-sm text-gold">Target {money(target, event?.currency || "ZAR")}, fee included.</p>
      <Button disabled={!typeId}>Create pool</Button>
    </form>
  );
}

export default function NewStokvelPage() {
  return (
    <Suspense fallback={<p>Opening…</p>}>
      <NewPool />
    </Suspense>
  );
}

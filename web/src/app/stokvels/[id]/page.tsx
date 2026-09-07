"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";
import Link from "next/link";

type Pool = {
  id: string;
  name: string;
  status: string;
  targetAmount: number;
  pooled: number;
  event: { title: string; slug: string };
  members: { phone: string; contributed: number }[];
};

export default function StokvelDetail() {
  const { id } = useParams<{ id: string }>();
  const [pool, setPool] = useState<Pool | null>(null);
  const [amount, setAmount] = useState("100");

  async function load() {
    setPool(await api<Pool>(`/api/v1/stokvels/${id}`));
  }
  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, [id]);

  if (!pool) return <p>Opening pool…</p>;
  const pct = Math.min(100, Math.round((Number(pool.pooled) / Number(pool.targetAmount)) * 100));

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <p className="text-xs uppercase text-gold">{pool.status}</p>
      <h1 className="font-display text-4xl">{pool.name}</h1>
      <p className="text-paper/65">
        Saving toward <Link href={`/events/${pool.event.slug}`} className="text-gold">{pool.event.title}</Link>
      </p>
      <div className="card p-5">
        <p className="font-display text-4xl text-gold">
          {zar(pool.pooled)} / {zar(pool.targetAmount)}
        </p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
          <div className="h-full bg-gold" style={{ width: `${pct}%` }} />
        </div>
        <ul className="mt-4 space-y-1 text-sm">
          {pool.members.map((m) => (
            <li key={m.phone} className="flex justify-between">
              <span>{m.phone}</span>
              <span>{zar(m.contributed)}</span>
            </li>
          ))}
        </ul>
      </div>
      {getToken() ? (
        <form
          className="card space-y-3 p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api(`/api/v1/stokvels/${id}/contribute`, {
                method: "POST",
                body: JSON.stringify({ amount, method: "eft" }),
              });
              toast.success("Contribution in");
              load();
            } catch (err) {
              toast.error((err as Error).message);
            }
          }}
        >
          <Field label="Contribute (ZAR)">
            <Input value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Button>Pay into the pot</Button>
        </form>
      ) : (
        <Link href="/login" className="text-gold">
          Sign in to contribute
        </Link>
      )}
    </div>
  );
}

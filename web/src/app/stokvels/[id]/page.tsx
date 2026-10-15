"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, safeNext, zar } from "@/lib/api";
import { whatsAppHref } from "@/lib/share";
import { Button, Field, Input } from "@/components/ui";
import Link from "next/link";

type Pool = {
  id: string;
  name: string;
  status: string;
  targetAmount: number;
  pooled: number;
  shareUrl?: string;
  event: { title: string; slug: string };
  members?: { phone: string; contributed: number }[];
};

export default function StokvelDetail() {
  const { id } = useParams<{ id: string }>();
  const [pool, setPool] = useState<Pool | null>(null);
  const [amount, setAmount] = useState("100");
  const [note, setNote] = useState("");

  async function load() {
    if (!getToken()) {
      setNote("signin");
      return;
    }
    try {
      setPool(await api<Pool>(`/api/v1/stokvels/${id}`));
      setNote("");
    } catch (e) {
      setNote((e as Error).message);
    }
  }
  useEffect(() => {
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per id; load/send only read state
  }, [id]);

  if (note === "signin") {
    return (
      <p>
        <Link href={`/login?next=${encodeURIComponent(safeNext(`/stokvels/${id}`))}`} className="text-gold">Sign in</Link> to open this pool.
      </p>
    );
  }
  if (note && !pool) {
    return (
      <div className="space-y-3">
        <p className="text-danger">{note}</p>
        {getToken() && (
          <Button
            onClick={async () => {
              try {
                setPool(await api<Pool>(`/api/v1/stokvels/${id}/join`, { method: "POST" }));
                setNote("");
              } catch (err) {
                toast.error((err as Error).message);
              }
            }}
          >
            Join this stokvel
          </Button>
        )}
      </div>
    );
  }
  if (!pool) return <p>Opening pool…</p>;
  const pct = Math.min(100, Math.round((Number(pool.pooled) / Number(pool.targetAmount)) * 100));
  const share = pool.shareUrl || "";
  const text = `Join ${pool.name} for ${pool.event.title}. ${share}`;

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <p className="text-xs uppercase text-gold">{pool.status}</p>
      <h1 className="font-display text-4xl">{pool.name}</h1>
      <p className="text-muted">
        Saving toward <Link href={`/events/${pool.event.slug}`} className="text-gold">{pool.event.title}</Link>
      </p>
      {share && (
        <a className="inline-flex rounded-full bg-[#25D366] px-5 py-2.5 text-sm font-semibold text-[#0B1A10]" href={whatsAppHref(text)}>
          Send on WhatsApp
        </a>
      )}
      <div className="card p-5">
        <p className="font-display text-4xl text-gold">
          {zar(pool.pooled)} / {zar(pool.targetAmount)}
        </p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
          <div className="h-full bg-gold" style={{ width: `${pct}%` }} />
        </div>
        <ul className="mt-4 space-y-1 text-sm">
          {(pool.members || []).map((m) => (
            <li key={m.phone} className="flex justify-between">
              <span>{m.phone}</span>
              <span>{zar(m.contributed)}</span>
            </li>
          ))}
        </ul>
      </div>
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
    </div>
  );
}

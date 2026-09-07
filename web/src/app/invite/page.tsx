"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { api, getToken, zar } from "@/lib/api";
import { Button } from "@/components/ui";

type Invite = {
  code: string;
  credit: number;
  sharePath: string;
  referrals: { id: string; name: string; amount: number; status: string }[];
};

export default function InvitePage() {
  const [invite, setInvite] = useState<Invite | null>(null);
  const [needLogin, setNeedLogin] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      setNeedLogin(true);
      return;
    }
    api<Invite>("/api/v1/invite").then(setInvite).catch((e) => toast.error(e.message));
  }, []);

  if (needLogin) {
    return (
      <p>
        <Link href="/login" className="text-gold">Sign in</Link> to get your referral code.
      </p>
    );
  }
  if (!invite) return <p>Loading invite…</p>;

  const url = typeof window !== "undefined" ? `${window.location.origin}${invite.sharePath}` : invite.sharePath;

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Bring a friend</p>
        <h1 className="font-display text-5xl">R20 when they buy</h1>
        <p className="mt-2 text-paper/65">
          Share your code. First paid order from that friend drops R20 into your EvTix wallet. Use it at checkout.
        </p>
      </div>
      <div className="card space-y-4 p-6 text-center">
        <p className="text-xs uppercase text-paper/50">Your code</p>
        <p className="font-display text-5xl text-gold">{invite.code}</p>
        <p className="text-sm text-paper/55">Wallet balance {zar(invite.credit)}</p>
        <Button
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            toast.success("Link copied. WhatsApp it.");
          }}
        >
          Copy WhatsApp link
        </Button>
      </div>
      <div className="card p-5">
        <h2 className="font-display text-2xl">Friends who paid</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {invite.referrals.map((r) => (
            <li key={r.id} className="flex justify-between border-b border-[var(--line)] py-2">
              <span>{r.name}</span>
              <span className="text-gold">{zar(r.amount)}</span>
            </li>
          ))}
          {!invite.referrals.length && <p className="text-paper/50">Nobody has used your code yet.</p>}
        </ul>
      </div>
    </div>
  );
}

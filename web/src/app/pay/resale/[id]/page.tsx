"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui";

type Checkout = {
  configured?: boolean;
  paid?: boolean;
  reissued?: boolean;
  checkoutUrl?: string;
  message?: string;
  status?: string;
};

export default function ResalePayPage() {
  const { id } = useParams<{ id: string }>();
  const [result, setResult] = useState<Checkout | null>(null);
  const [busy, setBusy] = useState(false);

  async function pay() {
    setBusy(true);
    try {
      const out = await api<Checkout>(`/api/v1/resale/${id}/buy`, { method: "POST" });
      setResult(out);
      if (out.configured && out.checkoutUrl && !out.checkoutUrl.includes("unconfigured") && out.checkoutUrl.startsWith("http")) {
        window.location.assign(out.checkoutUrl);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="card space-y-4 p-6 text-center">
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Resale</p>
        <h1 className="font-display text-4xl">{result && result.configured === false ? "Online payment is not switched on yet" : "Pay for your resale ticket"}</h1>
        <p className="text-sm text-paper/75">
          {result?.message ||
            "A cleared payment retires the seller’s code and issues a new one. This page cannot mark the sale paid."}
        </p>
        {result?.paid === false && <p className="text-sm text-paper/70">Status: unpaid. The old code stays dead only after the provider confirms the funds.</p>}
        {!result && (
          <Button className="w-full" disabled={busy} onClick={pay}>
            Continue
          </Button>
        )}
        <Link href={`/resale/${id}`} className="inline-flex text-sm text-gold">
          Back to the listing
        </Link>
      </div>
    </div>
  );
}

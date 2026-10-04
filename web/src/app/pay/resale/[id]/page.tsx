"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

export default function ResalePayPage() {
  const { id } = useParams<{ id: string }>();

  return (
    <div className="mx-auto max-w-md">
      <div className="card space-y-4 p-6 text-center">
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Resale</p>
        <h1 className="font-display text-4xl">Payment is not configured</h1>
        <p className="text-sm text-paper/65">
          This page cannot take money, transfer the ticket, or mark the sale paid. The listing stays as it is until a real payment provider confirms the funds.
        </p>
        <Link
          href={`/resale/${id}`}
          className="inline-flex rounded-full bg-gold px-5 py-2.5 text-sm font-semibold text-ink"
        >
          Back to the listing
        </Link>
      </div>
    </div>
  );
}

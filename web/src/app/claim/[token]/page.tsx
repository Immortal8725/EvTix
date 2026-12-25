"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, safeNext, when } from "@/lib/api";
import { Button } from "@/components/ui";
import Link from "next/link";

type Preview = {
  status: string;
  claimable: boolean;
  event: { title: string; slug: string; startDateTime: string; venueName: string };
};

export default function ClaimPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const [preview, setPreview] = useState<Preview | null>(null);

  useEffect(() => {
    api<Preview>(`/api/v1/transfers/${token}`).then(setPreview).catch((e) => toast.error(e.message));
  }, [token]);

  if (!preview) return <p>Opening the ticket…</p>;

  return (
    <div className="mx-auto max-w-md space-y-4">
      <p className="text-xs uppercase tracking-[0.2em] text-gold">A ticket for you</p>
      <h1 className="font-display text-4xl">{preview.event.title}</h1>
      <p className="text-muted">{when(preview.event.startDateTime)} · {preview.event.venueName}</p>
      <p className="text-sm text-muted">Claiming it once retires the sender’s QR. It is a gift, still inside the resale cap.</p>
      {preview.claimable ? (
        getToken() ? (
          <Button
            onClick={async () => {
              try {
                const claimed = await api<{ ticketId: string }>(`/api/v1/transfers/${token}/claim`, { method: "POST" });
                toast.success("It’s yours");
                router.push(`/tickets/${claimed.ticketId}`);
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
          >
            Claim ticket
          </Button>
        ) : (
          <Link href={`/login?next=${encodeURIComponent(safeNext(`/claim/${token}`))}`} className="inline-flex rounded-full bg-action px-5 py-2.5 text-sm font-semibold text-action-fg">
            Sign in to claim
          </Link>
        )
      ) : (
        <p>This link has already been used.</p>
      )}
    </div>
  );
}

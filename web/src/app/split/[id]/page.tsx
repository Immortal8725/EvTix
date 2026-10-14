"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, safeNext, zar } from "@/lib/api";
import { whatsAppHref } from "@/lib/share";
import { Badge, Button } from "@/components/ui";

type Member = { id: string; phone: string; status: string; share: number; canPay?: boolean };
type Group = {
  id: string;
  status: string;
  deadline: string;
  perPerson?: number;
  shareUrl?: string;
  shareText?: string;
  leader?: boolean;
  openSeat?: boolean;
  payableMemberId?: string;
  event: { title: string };
  ticketType: { name: string; price: number };
  members: Member[];
};

export default function SplitPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [g, setG] = useState<Group | null>(null);
  const [locked, setLocked] = useState("");

  useEffect(() => {
    if (!getToken()) {
      router.replace(`/login?next=${encodeURIComponent(safeNext(`/split/${id}`))}`);
      return;
    }
    api<Group>(`/api/v1/split/${id}`).then(setG).catch((e) => setLocked(e.message));
  }, [id, router]);

  if (locked) return <p className="text-danger">{locked}</p>;
  if (!g) return <p>Loading split…</p>;
  const due = g.perPerson ?? g.ticketType.price;
  const text = g.shareText || `${g.event.title}. Your share is ${zar(due)}. ${g.shareUrl || ""}`;

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <h1 className="font-display text-4xl">Split pay</h1>
      <p className="text-muted">
        {g.event.title} · {g.ticketType.name} · {zar(due)} each, fee included. Deadline {new Date(g.deadline).toLocaleString("en-ZA")}.
      </p>
      {g.shareUrl && (
        <a className="inline-flex rounded-full bg-[#25D366] px-5 py-2.5 text-sm font-semibold text-[#0B1A10]" href={whatsAppHref(text)}>
          Send on WhatsApp
        </a>
      )}
      <div className="space-y-2">
        {g.members.map((m) => (
          <div key={m.id} className="card flex items-center justify-between p-4">
            <div>
              <p className="font-semibold">{m.phone}</p>
              <Badge tone={m.status === "paid" ? "moss" : "gold"}>{m.status}</Badge>
            </div>
            {m.status !== "paid" && m.canPay && (
              <Button
                onClick={async () => {
                  try {
                    const pay = await api<{ checkoutUrl?: string; configured?: boolean; message?: string }>(
                      `/api/v1/group-bookings/${id}/members/${m.id}/pay`,
                      { method: "POST" },
                    );
                    if (pay.configured === false) {
                      toast.error(pay.message || "Payment is not configured");
                    }
                    if (pay.checkoutUrl) router.push(pay.checkoutUrl);
                  } catch (e) {
                    toast.error((e as Error).message);
                  }
                }}
              >
                Pay share
              </Button>
            )}
          </div>
        ))}
        {!g.members.length && g.openSeat && g.payableMemberId && (
          <Button
            onClick={async () => {
              try {
                const pay = await api<{ checkoutUrl?: string }>(`/api/v1/group-bookings/${id}/members/${g.payableMemberId}/pay`, { method: "POST" });
                if (pay.checkoutUrl) router.push(pay.checkoutUrl);
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
          >
            Pay an open share · {zar(due)}
          </Button>
        )}
      </div>
    </div>
  );
}

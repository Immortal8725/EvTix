"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar } from "@/lib/api";
import { Badge, Button } from "@/components/ui";

type Group = {
  id: string;
  status: string;
  deadline: string;
  event: { title: string };
  ticketType: { name: string; price: number };
  members: { id: string; phone: string; status: string; share: number }[];
};

export default function SplitPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [g, setG] = useState<Group | null>(null);

  useEffect(() => {
    api<Group>(`/api/v1/split/${id}`).then(setG).catch((e) => toast.error(e.message));
  }, [id]);

  if (!g) return <p>Loading split…</p>;

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <h1 className="font-display text-4xl">Split pay</h1>
      <p className="text-paper/70">
        {g.event.title} · {g.ticketType.name} · {zar(g.ticketType.price)} each. Deadline {new Date(g.deadline).toLocaleString("en-ZA")}.
      </p>
      <div className="space-y-2">
        {g.members.map((m) => (
          <div key={m.id} className="card flex items-center justify-between p-4">
            <div>
              <p className="font-semibold">{m.phone}</p>
              <Badge tone={m.status === "paid" ? "moss" : "gold"}>{m.status}</Badge>
            </div>
            {m.status !== "paid" && (
              <Button
                onClick={async () => {
                  if (!getToken()) {
                    router.push("/login");
                    return;
                  }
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
      </div>
    </div>
  );
}

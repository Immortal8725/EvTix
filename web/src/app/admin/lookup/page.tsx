"use client";

import { askText } from "@/components/dialog";
import { useState } from "react";
import { Button, Input } from "@/components/ui";
import { api, zar } from "@/lib/api";
import { adminAction } from "@/lib/admin";

type Order = { id: string; eventTitle: string; total: number; status: string; buyerFirstName?: string; buyerPhone?: string; tickets?: string };

export default function Lookup() {
  const [q, setQ] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [limit, setLimit] = useState(0);
  const [note, setNote] = useState("");

  async function search() {
    try {
      const d = await api<{ orders: Order[]; adminRefundLimit: number }>(`/api/v1/admin/lookup?q=${encodeURIComponent(q.trim())}`);
      setOrders(d.orders ?? []);
      setLimit(Number(d.adminRefundLimit ?? 0));
      setNote(d.orders?.length ? "" : "No orders found.");
    } catch (e) {
      setNote((e as Error).message);
    }
  }

  return (
    <div className="space-y-3">
      <h2 className="font-display text-2xl">Order lookup</h2>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
      >
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Booking reference, order number or phone" />
        <Button type="submit">Look up</Button>
      </form>
      {note && <p className="text-paper/70">{note}</p>}
      {orders.map((o) => (
        <div key={o.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-semibold">
              {o.eventTitle} · {zar(o.total)}
            </p>
            <p className="text-sm text-paper/70">
              {o.status} · {o.buyerFirstName} {o.buyerPhone} · Tickets: {o.tickets ?? "none"}
            </p>
          </div>
          {o.status === "paid" && (
            <Button
              variant="ember"
              onClick={async () => {
                const reason = await askText("Refund this order?", { label: "Reason for the refund", confirmLabel: "Refund", danger: true });
                if (reason && (await adminAction("POST", `/api/v1/admin/orders/${o.id}/refund`, { reason }, "Refund recorded"))) search();
              }}
            >
              {Number(o.total) > limit ? "Refund (super admin)" : "Refund"}
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui";

type Org = { id: string; businessName: string; status: string; contactEmail: string; bankName: string };

export default function AdminPage() {
  const [rows, setRows] = useState<Org[]>([]);

  async function load() {
    try {
      const d = await api<{ organizers: Org[] }>("/api/v1/admin/organizers/pending");
      setRows(d.organizers);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-5">
      <h1 className="font-display text-4xl">Approve organisers</h1>
      <p className="text-sm">
        <a href="/admin/roles" className="text-gold hover:underline">
          Roles: grant, revoke and approve requests (super admin) →
        </a>
        {" · "}
        <a href="/admin/societies" className="text-gold hover:underline">Student societies →</a>
        {" · "}
        <a href="/admin/ambassadors" className="text-gold hover:underline">Campus ambassadors (super admin) →</a>
      </p>
      {!rows.length && <p className="text-paper/60">Nothing pending.</p>}
      {rows.map((o) => (
        <div key={o.id} className="card flex items-center justify-between p-4">
          <div>
            <p className="font-display text-2xl">{o.businessName}</p>
            <p className="text-sm text-paper/55">
              {o.contactEmail} · {o.bankName}
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              onClick={async () => {
                await api(`/api/v1/admin/organizers/${o.id}/approve`, { method: "PUT" });
                toast.success("Approved");
                load();
              }}
            >
              Approve
            </Button>
            <Button
              variant="ember"
              onClick={async () => {
                await api(`/api/v1/admin/organizers/${o.id}/reject`, {
                  method: "PUT",
                  body: JSON.stringify({ reason: "Incomplete bank details" }),
                });
                load();
              }}
            >
              Reject
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

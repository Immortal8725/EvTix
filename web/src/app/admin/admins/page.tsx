"use client";

import { askConfirm } from "@/components/dialog";
import { useState } from "react";
import { Badge, Button, Input } from "@/components/ui";
import { adminAction, useAdmin } from "@/lib/admin";

type Adm = { id: string; firstName?: string; lastName?: string; phone: string; role: string };

export default function Admins() {
  const { data, reload } = useAdmin<{ admins: Adm[] }>("/api/v1/super/admins");
  const [phone, setPhone] = useState("");
  return (
    <div className="space-y-3">
      <h2 className="font-display text-2xl">Admins</h2>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await adminAction("POST", "/api/v1/super/admins", { phone, role: "admin" }, "Admin added")) {
            setPhone("");
            reload();
          }
        }}
      >
        <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Their Azantix phone number" />
        <Button type="submit">Add an admin</Button>
      </form>
      {(data?.admins ?? []).map((a) => (
        <div key={a.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-semibold">{`${a.firstName ?? ""} ${a.lastName ?? ""}`.trim() || "—"}</p>
            <p className="text-sm text-paper/60">{a.phone}</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={a.role === "super_admin" ? "ember" : "gold"}>{a.role === "super_admin" ? "Super admin" : "Admin"}</Badge>
            {a.role === "admin" && (
              <>
                <Button variant="ghost" onClick={async () => (await adminAction("PUT", `/api/v1/super/admins/${a.id}/promote`, {}, "Promoted to super admin")) && reload()}>
                  Promote
                </Button>
                <Button
                  variant="ember"
                  onClick={async () => (await askConfirm("Remove this admin?", { confirmLabel: "Remove", danger: true })) && (await adminAction("DELETE", `/api/v1/super/admins/${a.id}`, {}, "Admin removed")) && reload()}
                >
                  Remove
                </Button>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

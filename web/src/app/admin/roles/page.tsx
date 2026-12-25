"use client";

import { askConfirm } from "@/components/dialog";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, roleLabel } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";

type Req = { id: string; role: string; note?: string; phone: string; firstName?: string; lastName?: string };
type Person = { id: string; name: string; phone: string; activeRole: string; roles: string[]; grantable: string[] };

/** Super admin only. The API re-checks super admin on every call and audits every change. */
export default function RolesAdminPage() {
  const [requests, setRequests] = useState<Req[]>([]);
  const [phone, setPhone] = useState("");
  const [person, setPerson] = useState<Person | null>(null);

  async function load() {
    try {
      setRequests((await api<{ requests: Req[] }>("/api/v1/super/roles/requests")).requests);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const [declining, setDeclining] = useState("");
  const [reason, setReason] = useState("");

  async function decide(id: string, decision: "approve" | "decline") {
    try {
      const body = decision === "decline" ? { note: reason.trim() } : {};
      await api(`/api/v1/super/roles/requests/${id}/${decision}`, { method: "PUT", body: JSON.stringify(body) });
      setDeclining("");
      setReason("");
      toast.success(decision === "approve" ? "Role granted" : "Request declined");
      load();
    } catch (e) {
      toast.error(`Could not ${decision} request: ${(e as Error).message}`);
      load();
    }
  }

  async function find() {
    try {
      setPerson(await api<Person>(`/api/v1/super/roles/user?phone=${encodeURIComponent(phone)}`));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function change(role: string, grant: boolean) {
    if (!person) return;
    if (!(await askConfirm(`${grant ? "Grant" : "Revoke"} ${roleLabel(role)} for ${person.name}?`, { confirmLabel: grant ? "Grant" : "Revoke", danger: !grant }))) return;
    try {
      setPerson(
        await api<Person>(`/api/v1/super/roles/user/${person.id}/${grant ? "grant" : "revoke"}`, {
          method: "POST",
          body: JSON.stringify({ role }),
        }),
      );
      toast.success(grant ? "Role granted" : "Role revoked");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-8">
      <h2 className="font-display text-2xl">Roles</h2>
      <p className="text-paper/70">Everyone is an Explorer. Every other role is granted or revoked here, by a super admin only.</p>

      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-widest text-gold">Requests</h2>
        {!requests.length && <p className="text-paper/70">No role requests waiting.</p>}
        {requests.map((r) => (
          <div key={r.id} className="card flex flex-wrap items-center justify-between gap-4 p-4">
            <div>
              <p className="font-semibold">{`${r.firstName ?? ""} ${r.lastName ?? ""}`.trim() || r.phone}</p>
              <p className="text-sm text-paper/70">
                {r.phone} · asks for {roleLabel(r.role)}
                {r.note ? ` · “${r.note}”` : ""}
              </p>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => { setDeclining(declining === r.id ? "" : r.id); setReason(""); }} variant="ghost">
                Decline
              </Button>
              <Button onClick={() => decide(r.id, "approve")}>Approve</Button>
            </div>
            {declining === r.id && (
              <div className="w-full space-y-2">
                <Field label="Reason (the applicant sees this)">
                  <Input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="What they need to fix before asking again" />
                </Field>
                <Button variant="ember" disabled={reason.trim().length < 5} onClick={() => decide(r.id, "decline")}>
                  Decline with this reason
                </Button>
              </div>
            )}
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-widest text-gold">Roles on a number</h2>
        <div className="flex items-end gap-3">
          <Field label="Phone number">
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08X XXX XXXX" />
          </Field>
          <Button onClick={find}>Find</Button>
        </div>
        {person && (
          <div className="card space-y-3 p-4">
            <p className="font-semibold">
              {person.name} · {person.phone}
            </p>
            <p className="text-sm text-paper/70">Currently using {roleLabel(person.activeRole)}</p>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full border border-line px-3 py-1 text-sm">Explorer · always</span>
              {person.grantable.map((r) => {
                const held = person.roles.includes(r);
                return (
                  <button
                    key={r}
                    onClick={() => change(r, !held)}
                    className={`rounded-full border px-3 py-1 text-sm ${held ? "border-gold bg-gold text-ink" : "border-line"}`}
                  >
                    {held ? "✓ " : "+ "}
                    {roleLabel(r)}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

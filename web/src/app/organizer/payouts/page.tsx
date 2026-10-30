"use client";
import { SameDayPayouts } from "./same-day";

import { ActionLink } from "@/components/action-link";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge, Button, Field, Input, Select } from "@/components/ui";
import { api, when, zar } from "@/lib/api";

type Bank = { bankName?: string; account?: string; holder?: string; branchCode?: string; accountType?: string; status: string; note?: string; updatedAt?: string };
type Line = { id: string; amount: number; status: string; kind: string; scheduledFor?: string; paidAt?: string; holdReason?: string; bankReference?: string; eventTitle?: string };
type View = { bank: Bank; banks: string[]; totals: { status: string; count: number; amount: number }[]; payouts: Line[]; providerLive: boolean };

const BANK_NOTE: Record<string, string> = {
  missing: "Add your bank details so we can pay you.",
  pending_check: "Thanks. We check new bank details against your bank confirmation letter before the first payout.",
  verified: "Verified. Payouts go to this account.",
  rejected: "We couldn't verify these details. Please fix them and save again.",
};
const STATUS: Record<string, string> = { pending: "Scheduled", approved: "Approved", held: "On hold", batched: "Being paid", paid: "Paid" };

function title(b: string) {
  return b === "fnb" ? "FNB" : b === "absa" ? "Absa" : b === "tymebank" ? "TymeBank" : b.replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function OrganiserPayouts() {
  const [v, setV] = useState<View | null>(null);
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ bankName: "", branchCode: "", accountNumber: "", accountType: "cheque", accountHolder: "" });

  async function load() {
    try {
      const d = await api<View>("/api/v1/organizer/payouts/summary");
      setV(d);
      setEdit(d.bank.status === "missing" || d.bank.status === "rejected");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const d = await api<View>("/api/v1/organizer/bank", { method: "PUT", body: JSON.stringify(f) });
      setV(d);
      setEdit(false);
      setF({ ...f, accountNumber: "" });
      toast.success("Bank details saved");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const sum = (s: string[]) => (v?.totals ?? []).filter((t) => s.includes(t.status)).reduce((a, t) => a + Number(t.amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl">Payouts</h1>
      <ActionLink href="/organizer/payouts/statement">Statement per event (CSV)</ActionLink>
        <Link href="/organizer" className="text-sm text-gold hover:underline">
          ← Dashboard
        </Link>
      </div>

      <SameDayPayouts />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Paid to you", zar(sum(["paid"]))],
          ["On the way", zar(sum(["approved", "batched"]))],
          ["Scheduled", zar(sum(["pending"]))],
          ["On hold", zar(sum(["held"]))],
        ].map(([l, x]) => (
          <div key={l} className="card p-4">
            <p className="text-xs uppercase tracking-wide text-paper/70">{l}</p>
            <p className="mt-1 font-display text-2xl">{x}</p>
          </div>
        ))}
      </div>

      <section className="card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl">Bank account</h2>
          {v && <Badge tone={v.bank.status === "verified" ? "moss" : v.bank.status === "rejected" ? "danger" : "gold"}>{v.bank.status.replace("_", " ")}</Badge>}
        </div>
        {v && <p className="text-sm text-paper/70">{v.bank.note && v.bank.status === "rejected" ? `${BANK_NOTE.rejected} Reason: ${v.bank.note}` : BANK_NOTE[v.bank.status]}</p>}
        {v && !edit && v.bank.account && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>
              {v.bank.holder} · {v.bank.bankName} · {v.bank.accountType} {v.bank.account}
            </p>
            <Button variant="ghost" onClick={() => setEdit(true)}>
              Change
            </Button>
          </div>
        )}
        {v && edit && (
          <form onSubmit={save} className="grid gap-3 md:grid-cols-2">
            <Field label="Bank">
              <Select required value={f.bankName} onChange={(e) => setF({ ...f, bankName: e.target.value })}>
                <option value="">Choose your bank</option>
                {v.banks.map((b) => (
                  <option key={b} value={b}>
                    {title(b)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Account holder (as the bank has it)">
              <Input required value={f.accountHolder} onChange={(e) => setF({ ...f, accountHolder: e.target.value })} />
            </Field>
            <Field label="Account number">
              <Input required inputMode="numeric" autoComplete="off" value={f.accountNumber} onChange={(e) => setF({ ...f, accountNumber: e.target.value })} />
            </Field>
            <Field label="Account type">
              <Select value={f.accountType} onChange={(e) => setF({ ...f, accountType: e.target.value })}>
                <option value="cheque">Cheque / current</option>
                <option value="savings">Savings</option>
                <option value="transmission">Transmission</option>
              </Select>
            </Field>
            <Field label="Branch code (leave blank for the universal code)">
              <Input inputMode="numeric" value={f.branchCode} onChange={(e) => setF({ ...f, branchCode: e.target.value })} />
            </Field>
            <div className="flex items-end gap-2">
              <Button type="submit" disabled={busy}>
                Save bank details
              </Button>
              {v.bank.account && (
                <Button type="button" variant="ghost" onClick={() => setEdit(false)}>
                  Cancel
                </Button>
              )}
            </div>
            <p className="text-xs text-paper/70 md:col-span-2">Your account number is stored encrypted. We only ever show the last four digits.</p>
          </form>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl">History</h2>
        {v && !v.payouts.length && <p className="text-paper/70">No payouts yet. They appear here after your first paid ticket sale.</p>}
        {(v?.payouts ?? []).map((p) => (
          <div key={p.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">
                {zar(p.amount)} · {p.eventTitle ?? "Event"}
                {p.kind === "reserve" ? " (reserve)" : ""}
              </p>
              <p className="text-sm text-paper/70">
                {p.status === "paid" ? `Paid ${when(p.paidAt)}${p.bankReference ? ` · ref ${p.bankReference}` : ""}` : `Due ${when(p.scheduledFor)}`}
                {p.holdReason ? ` · ${p.holdReason}` : ""}
              </p>
            </div>
            <Badge tone={p.status === "paid" ? "moss" : p.status === "held" ? "danger" : "mute"}>{STATUS[p.status] ?? p.status}</Badge>
          </div>
        ))}
      </section>
    </div>
  );
}

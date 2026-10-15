"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { siteUrl } from "@/lib/site";
import { affiliateLink, AffiliateDash, BANK_TEXT, bankLabel, BANKS, conversion, PAYOUT_TEXT, payoutBlocker, rand } from "@/lib/affiliate";
import { Badge, Button, Field, Input, Select } from "@/components/ui";

/** Affiliate dashboard. Counts and amounts only: affiliates never see who bought. */
export default function AffiliatePage() {
  const [d, setD] = useState<AffiliateDash | null>(null);
  const [err, setErr] = useState("");
  const [bank, setBank] = useState({ bankName: "Capitec", accountNumber: "", accountType: "cheque", holder: "", branchCode: "" });
  const [editBank, setEditBank] = useState(false);

  async function load() {
    try {
      setD(await api<AffiliateDash>("/api/v1/affiliate/me"));
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  useEffect(() => {
    if (!getToken()) {
      setErr("login");
      return;
    }
    load();
  }, []);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Link copied");
    } catch {
      toast.error("Copy failed. Press and hold the link to copy it.");
    }
  }

  async function saveBank() {
    try {
      setD(await api<AffiliateDash>("/api/v1/affiliate/bank", { method: "PUT", body: JSON.stringify(bank) }));
      setEditBank(false);
      setBank({ ...bank, accountNumber: "" });
      toast.success("Bank account saved. We'll check it before your first payout.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function requestPayout() {
    try {
      setD(await api<AffiliateDash>("/api/v1/affiliate/payouts", { method: "POST" }));
      toast.success("Payout requested");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (err === "login") return <Link href="/login" className="text-gold">Sign in</Link>;
  if (err) {
    return (
      <div className="space-y-3">
        <h1 className="font-display text-4xl">Affiliate programme</h1>
        <p className="text-paper/70">{err}</p>
        <p className="text-paper/70">
          Affiliates are approved by Azantix. <Link href="/applications" className="text-gold">Ask for the affiliate role</Link>.
        </p>
      </div>
    );
  }
  if (!d) return <p>Loading…</p>;

  const link = affiliateLink(siteUrl, d.code);
  const blocker = payoutBlocker(d);
  const showBankForm = editBank || d.bank.status === "missing" || d.bank.status === "rejected";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-gold">Affiliate · {d.code}</p>
          <h1 className="font-display text-5xl">Your earnings</h1>
          <p className="mt-2 max-w-2xl text-paper/70">
            You earn {Number(d.sharePct)}% of the Azantix booking fee on every paid order made through your link. Earnings become
            available once the event is over.
          </p>
        </div>
        {d.status !== "active" && <Badge tone="danger">Paused</Badge>}
      </div>

      <section className="card space-y-3 p-5">
        <h2 className="text-xs font-bold uppercase tracking-widest text-gold">Your link</h2>
        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded-lg border border-line px-3 py-2 text-sm" data-testid="aff-link">{link}</code>
          <Button variant="ghost" onClick={() => copy(link)}>Copy</Button>
          <a href={`https://wa.me/?text=${encodeURIComponent(`Get your tickets on Azantix: ${link}`)}`} target="_blank" rel="noreferrer">
            <Button variant="whatsapp">Share on WhatsApp</Button>
          </a>
        </div>
        <p className="text-sm text-paper/60">Add <code>?ref={d.code}</code> to any Azantix event link to earn on that event.</p>
      </section>

      <section className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Visits", String(d.clicks)],
          ["Orders", String(d.orders)],
          ["Tickets", String(d.tickets)],
          ["Conversion", conversion(d.orders, d.clicks)],
          ["Waiting for event", rand(d.pending)],
          ["Available", rand(d.available)],
        ].map(([k, v]) => (
          <div key={k} className="card p-4">
            <p className="text-xs uppercase tracking-widest text-paper/60">{k}</p>
            <p className="mt-1 font-display text-2xl">{v}</p>
          </div>
        ))}
      </section>
      {Number(d.available) < 0 && (
        <p className="text-sm text-danger">An order you were paid for was refunded. {rand(-d.available)} comes off your next earnings.</p>
      )}

      <section className="card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-widest text-gold">Payouts</h2>
            <p className="text-sm text-paper/70">Paid so far: {rand(d.paid)}{Number(d.inPayout) > 0 ? ` · on its way: ${rand(d.inPayout)}` : ""}</p>
          </div>
          <Button disabled={!!blocker} onClick={requestPayout}>Request {rand(Math.max(0, Number(d.available)))}</Button>
        </div>
        {blocker && <p className="text-sm text-paper/60">{blocker}</p>}
        {d.payouts.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-sm">
            <span>{new Date(p.requestedAt).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" })}</span>
            <span className="font-semibold">{rand(p.amount)}</span>
            <Badge tone={p.status === "paid" ? "moss" : p.status === "held" || p.status === "rejected" ? "danger" : "gold"}>{PAYOUT_TEXT[p.status] ?? p.status}</Badge>
            {p.reason && <span className="w-full text-paper/60">{p.reason}</span>}
            {p.bankReference && <span className="w-full text-paper/60">Bank reference {p.bankReference}</span>}
          </div>
        ))}
      </section>

      <section className="card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-widest text-gold">Bank account</h2>
          <Badge tone={d.bank.status === "verified" ? "moss" : d.bank.status === "rejected" ? "danger" : "gold"}>{BANK_TEXT[d.bank.status] ?? d.bank.status}</Badge>
        </div>
        {d.bank.account && !showBankForm && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p>{d.bank.holder} · {bankLabel(d.bank.bankName)} · {d.bank.account}</p>
            <Button variant="ghost" onClick={() => setEditBank(true)}>Change</Button>
          </div>
        )}
        {d.bank.note && <p className="text-sm text-danger">{d.bank.note}</p>}
        {showBankForm && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Bank">
              <Select value={bank.bankName} onChange={(e) => setBank({ ...bank, bankName: e.target.value })}>
                {BANKS.map((b) => <option key={b}>{b}</option>)}
              </Select>
            </Field>
            <Field label="Account type">
              <Select value={bank.accountType} onChange={(e) => setBank({ ...bank, accountType: e.target.value })}>
                <option value="cheque">Cheque / current</option>
                <option value="savings">Savings</option>
                <option value="transmission">Transmission</option>
              </Select>
            </Field>
            <Field label="Account number">
              <Input inputMode="numeric" autoComplete="off" value={bank.accountNumber} onChange={(e) => setBank({ ...bank, accountNumber: e.target.value })} />
            </Field>
            <Field label="Account holder (as the bank has it)">
              <Input value={bank.holder} onChange={(e) => setBank({ ...bank, holder: e.target.value })} />
            </Field>
            <div className="sm:col-span-2 flex gap-2">
              <Button onClick={saveBank}>Save bank account</Button>
              {editBank && <Button variant="ghost" onClick={() => setEditBank(false)}>Cancel</Button>}
            </div>
            <p className="sm:col-span-2 text-xs text-paper/60">We store the full number encrypted and only ever show the last four digits.</p>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-widest text-gold">By event</h2>
        {!d.events.length && <p className="text-paper/60">No orders through your link yet. Share it in your groups to get started.</p>}
        {d.events.length > 0 && (
          <div className="card overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="text-left text-paper/60">
                <tr><th className="p-3">Event</th><th className="p-3">Orders</th><th className="p-3">Tickets</th><th className="p-3">Earned</th><th className="p-3">Link</th></tr>
              </thead>
              <tbody>
                {d.events.map((e) => (
                  <tr key={e.id} className="border-t border-line">
                    <td className="p-3">{e.title}</td>
                    <td className="p-3">{e.orders}</td>
                    <td className="p-3">{e.tickets}</td>
                    <td className="p-3">{rand(e.earned)}</td>
                    <td className="p-3"><button className="text-gold hover:underline" onClick={() => copy(affiliateLink(siteUrl, d.code, e.slug))}>Copy event link</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { Badge, Button, Field } from "@/components/ui";
import { LegalDraftNotice } from "@/components/legal-draft";

type Req = { id: string; status: string; requestedAt: string; processedAt?: string; note?: string } | null;
type Data = { request: Req; blockers: string[] };

const STATUS: Record<string, { label: string; tone: "gold" | "moss" | "ember" | "mute" | "danger" }> = {
  pending: { label: "With our team", tone: "gold" },
  processed: { label: "Deleted", tone: "moss" },
  rejected: { label: "Not deleted", tone: "danger" },
  withdrawn: { label: "Withdrawn", tone: "mute" },
};

function when(iso?: string) {
  return iso ? new Date(iso).toLocaleString("en-ZA", { dateStyle: "medium", timeStyle: "short" }) : "";
}

export default function DeleteMyData() {
  const [state, setState] = useState<"loading" | "login" | "ready">("loading");
  const [d, setD] = useState<Data | null>(null);
  const [reason, setReason] = useState("");
  const [sure, setSure] = useState(false);

  useEffect(() => {
    if (!getToken()) return setState("login");
    api<Data>("/api/v1/users/me/deletion-request")
      .then((x) => { setD(x); setState("ready"); })
      .catch(() => setState("login"));
  }, []);

  async function send() {
    try {
      setD(await api<Data>("/api/v1/users/me/deletion-request", { method: "POST", body: JSON.stringify({ reason }) }));
      toast.success("Request sent. A super admin will handle it.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function withdraw() {
    try {
      setD(await api<Data>("/api/v1/users/me/deletion-request", { method: "DELETE" }));
      toast.success("Request withdrawn");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const open = d?.request?.status === "pending";
  return (
    <article className="mx-auto max-w-xl space-y-5">
      <p className="text-xs uppercase tracking-[0.2em] text-gold">POPIA</p>
      <h1 className="font-display text-4xl">Delete my account and data</h1>
      <LegalDraftNotice />
      <section className="card space-y-2 p-4" aria-labelledby="delete-steps">
        <h2 id="delete-steps" className="font-display text-xl">How to delete your account</h2>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-paper/80">
          <li>Sign in with the mobile number of the account you want deleted.</li>
          <li>Optionally tell us why you are leaving.</li>
          <li>Tick the confirmation and tap <strong>Request deletion</strong>.</li>
          <li>Follow your request on this page. You can withdraw it while it is still open.</li>
        </ol>
        <p className="text-xs text-paper/70">You can also reach this page from Profile → Delete my account.</p>
      </section>
      <p className="text-sm text-paper/75">
        We remove your name, number, email, ID number and profile. Reviews, review photos or a listing you own can be removed too if you ask for that in your request. Orders and payments are kept for as long as tax law requires (normally five years), but no longer name you. Deletion is normally completed within 30 days.{" "}
        <Link href="/privacy#delete" className="text-gold hover:underline">How deletion works</Link>
      </p>

      {state === "loading" && <p className="text-paper/70">Loading…</p>}
      {state === "login" && (
        <p className="card p-4 text-sm">
          <Link href="/login?next=/account/delete" className="text-gold">Sign in</Link> with the number you want deleted. If you no longer have that number, email support and we&apos;ll verify you another way.
        </p>
      )}

      {state === "ready" && d && (
        <>
          {d.request && (
            <section className="card space-y-2 p-4" aria-live="polite">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl">Your request</h2>
                <Badge tone={STATUS[d.request.status]?.tone ?? "mute"}>{STATUS[d.request.status]?.label ?? d.request.status}</Badge>
              </div>
              <p className="text-sm text-paper/70">Sent {when(d.request.requestedAt)}{d.request.processedAt ? ` · updated ${when(d.request.processedAt)}` : ""}</p>
              {d.request.note && <p className="text-sm">Note from our team: {d.request.note}</p>}
              {open && <Button variant="ghost" onClick={withdraw}>Withdraw my request</Button>}
            </section>
          )}

          {d.blockers.length > 0 && (
            <section className="card space-y-2 border-ember p-4">
              <h2 className="font-display text-xl">Before we can delete</h2>
              <ul className="list-disc pl-5 text-sm text-paper/80">
                {d.blockers.map((b) => <li key={b}>{b}</li>)}
              </ul>
              <p className="text-xs text-paper/70">You can still send the request now; we&apos;ll finish it once these are settled.</p>
            </section>
          )}

          {!open && d.request?.status !== "processed" && (
            <section className="card space-y-3 p-4">
              <Field label="Why are you leaving? (optional)">
                <textarea
                  className="w-full rounded-xl border border-line bg-transparent p-3 text-sm"
                  rows={3}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </Field>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="mt-1" />
                <span>I understand my account will be closed for good and I won&apos;t be able to sign in to it again.</span>
              </label>
              <Button variant="ember" disabled={!sure} onClick={send}>Request deletion</Button>
            </section>
          )}
        </>
      )}
    </article>
  );
}

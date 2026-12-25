"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, roleLabel } from "@/lib/api";
import { actionFor, Application, dayLabel, STATUS_TEXT, statusTone, stillAskable } from "@/lib/applications";
import { Badge, Button, Field, Input } from "@/components/ui";

type Mine = { applications: Application[]; roles: string[] };

/** The signed-in person's own applications: organiser, crew, vendor and any other role request. */
export default function ApplicationsPage() {
  const [data, setData] = useState<Mine | null>(null);
  const [err, setErr] = useState("");
  const [asking, setAsking] = useState("");
  const [note, setNote] = useState("");

  async function load() {
    try {
      setData(await api<Mine>("/api/v1/users/applications"));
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

  async function ask(role: string) {
    try {
      await api("/api/v1/users/role-requests", { method: "POST", body: JSON.stringify({ role, note: note.trim() || undefined }) });
      toast.success(`${roleLabel(role)} request sent`);
      setAsking("");
      setNote("");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (err === "login") {
    return (
      <div className="space-y-3">
        <h1 className="font-display text-4xl">My applications</h1>
        <Link href="/login" className="text-gold">Sign in to see your applications</Link>
      </div>
    );
  }
  if (err) return <p className="text-paper/70">{err}</p>;
  if (!data) return <p>Loading…</p>;

  const askable = stillAskable(data.applications, data.roles);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Account</p>
        <h1 className="font-display text-5xl">My applications</h1>
        <p className="mt-2 text-paper/70">Requests to host events, join the crew, sell as a vendor and more. A super admin reviews each one.</p>
      </div>

      {!data.applications.length && (
        <div className="card p-5">
          <p className="text-paper/70">You haven&apos;t applied for anything yet.</p>
        </div>
      )}

      {data.applications.map((a) => {
        const act = actionFor(a);
        return (
          <section key={a.role} className="card space-y-3 p-5" data-testid={`app-${a.role}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl">{a.label}</h2>
                {a.businessName && <p className="text-sm text-paper/70">{a.businessName}</p>}
              </div>
              <Badge tone={statusTone(a.status)}>{STATUS_TEXT[a.status]}</Badge>
            </div>
            {a.role === "organizer" && a.status === "pending" && (
              <ul className="space-y-1 text-sm text-paper/70">
                <li>Business and bank details: {STATUS_TEXT[a.businessReview ?? "pending"].toLowerCase()}</li>
                <li>Organiser role: {STATUS_TEXT[a.roleReview ?? "pending"].toLowerCase()}</li>
              </ul>
            )}
            {a.status === "declined" && (
              <div className="rounded-xl border border-danger/40 bg-danger/10 p-3">
                <p className="text-xs font-bold uppercase tracking-widest text-danger">Reason</p>
                <p className="mt-1">{a.reason || "No reason was given. Contact support if you need more detail."}</p>
              </div>
            )}
            <p className="text-paper/80">{a.nextStep}</p>
            <p className="text-xs text-paper/70">
              Sent {dayLabel(a.submittedAt)}
              {a.decidedAt ? ` · decided ${dayLabel(a.decidedAt)}` : ""}
            </p>
            {act?.href && (
              <Link href={act.href}>
                <Button variant={a.status === "approved" ? "gold" : "ghost"}>{act.label}</Button>
              </Link>
            )}
            {act?.reask && (
              <Button variant="ghost" onClick={() => setAsking(a.role)}>
                {act.label}
              </Button>
            )}
          </section>
        );
      })}

      {askable.length > 0 && (
        <section className="card space-y-3 p-5">
          <h2 className="text-xs font-bold uppercase tracking-widest text-gold">Host events or join a team</h2>
          <div className="flex flex-wrap gap-2">
            {askable.map((r) =>
              r === "organizer" ? (
                <Link key={r} href="/organizer/apply">
                  <Button variant="ghost">Become an Organiser</Button>
                </Link>
              ) : (
                <Button key={r} variant="ghost" onClick={() => setAsking(r)}>
                  {roleLabel(r)}
                </Button>
              ),
            )}
          </div>
        </section>
      )}

      {asking && (
        <section className="card space-y-3 p-5">
          <h2 className="font-display text-2xl">Ask for {roleLabel(asking)}</h2>
          <Field label="Anything the reviewer should know (optional)">
            <Input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Experience, company, PSIRA number…" />
          </Field>
          <div className="flex gap-2">
            <Button onClick={() => ask(asking)}>Send request</Button>
            <Button variant="ghost" onClick={() => setAsking("")}>
              Cancel
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

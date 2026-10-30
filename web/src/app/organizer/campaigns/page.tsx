"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, when } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";
import { SMS_MAX, campaignProblem } from "@/lib/growth";

type Data = { audience: Record<string, number>; campaigns: { id: string; channel: string; subject?: string; audience: number; sent: number; createdAt: string }[] };

/** POPIA s69: campaigns only reach people who said yes to news from you, and every message says how to stop. */
export default function CampaignsPage() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [channel, setChannel] = useState("email");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => api<Data>("/api/v1/organizer/campaigns").then(setD).catch((e) => setErr((e as Error).message));
  useEffect(() => {
    if (!getToken()) return setErr("Log in as an organiser to send campaigns.");
    load();
  }, []);

  async function send() {
    const problem = campaignProblem(channel, subject, body);
    if (problem) return toast.error(problem);
    const people = d?.audience[channel] ?? 0;
    if (!people) return toast.error("Nobody has opted in on this channel yet");
    if (!window.confirm(`Send to ${people} ${people === 1 ? "person" : "people"} who opted in?`)) return;
    setBusy(true);
    try {
      const r = await api<{ sent: number }>("/api/v1/organizer/campaigns", { method: "POST", body: JSON.stringify({ channel, subject, body }) });
      toast.success(`Sent to ${r.sent}`);
      setBody("");
      setSubject("");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (err) return <p className="card p-5 text-sm">{err}</p>;
  return (
    <div className="space-y-6">
      <Link href="/organizer" className="text-sm text-gold">← Dashboard</Link>
      <h1 className="font-display text-3xl">Campaigns</h1>
      <p className="text-sm text-paper/75">
        Only people who opted in to news from you get these (POPIA). We add who it&apos;s from and how to opt out. One campaign a day.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {(["email", "sms", "whatsapp"] as const).map((c) => (
          <div key={c} className="card p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-paper/70">{c === "sms" ? "SMS" : c === "whatsapp" ? "WhatsApp" : "Email"}</p>
            <p className="mt-1 font-display text-2xl">{(d?.audience[c] ?? 0).toLocaleString("en-ZA")}</p>
            <p className="text-xs text-paper/70">opted in</p>
          </div>
        ))}
      </div>
      <section className="card space-y-3 p-5">
        <Field label="Send by">
          <select className="w-full rounded-xl border border-line bg-transparent p-2" value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="email">Email</option>
            <option value="sms">SMS</option>
            <option value="whatsapp">WhatsApp</option>
          </select>
        </Field>
        {channel === "email" && (
          <Field label="Subject">
            <Input value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} />
          </Field>
        )}
        <Field label={channel === "sms" ? `Message (${body.length}/${SMS_MAX})` : "Message"}>
          <textarea className="min-h-32 w-full rounded-xl border border-line bg-transparent p-2" value={body} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <Button disabled={busy} onClick={send}>Send campaign</Button>
      </section>
      {!!d?.campaigns.length && (
        <section className="card space-y-2 p-5">
          <h2 className="font-display text-xl">Sent</h2>
          {d.campaigns.map((c) => (
            <p key={c.id} className="text-sm">{when(c.createdAt)} · {c.channel} · {c.subject || "—"} · {c.sent} of {c.audience}</p>
          ))}
        </section>
      )}
    </div>
  );
}

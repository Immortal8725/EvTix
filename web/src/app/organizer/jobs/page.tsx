"use client";

import { ActionLink } from "@/components/action-link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar } from "@/lib/api";
import { Brief, quotesLabel, VENDOR_TRADES } from "@/lib/vendor";
import { Badge, Button, Field, Input, Select, Textarea } from "@/components/ui";


export default function OrganizerJobs() {
  const [jobs, setJobs] = useState<Brief[]>([]);
  const [description, setDescription] = useState("Two gates, 18:00 until close. PSIRA-registered guards only.");
  const [title, setTitle] = useState("Security for doors");
  const [trade, setTrade] = useState("security");
  const [budget, setBudget] = useState("8000");

  async function load() {
    const d = await api<{ jobs: Brief[] }>("/api/v1/organizer/jobs");
    setJobs(d.jobs);
  }
  useEffect(() => {
    if (!getToken()) return;
    load().catch((e) => toast.error(e.message));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-5xl">Vendor briefs</h1>
        <ActionLink href="/organizer/crew">Hire Azantix crew</ActionLink>
      </div>
      <form
        className="card grid gap-3 p-5 md:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api("/api/v1/organizer/jobs", {
              method: "POST",
              body: JSON.stringify({ title, trade, budget, description }),
            });
            toast.success("Brief is live");
            load();
          } catch (err) {
            toast.error((err as Error).message);
          }
        }}
      >
        <Field label="Title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Trade">
          <Select value={trade} onChange={(e) => setTrade(e.target.value)}>
            {VENDOR_TRADES.map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </Select>
        </Field>
        <Field label="Budget ZAR">
          <Input value={budget} onChange={(e) => setBudget(e.target.value)} />
        </Field>
        <div className="md:col-span-2">
          <Field label="What you need">
            <Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
        </div>
        <Button className="self-end">Post brief</Button>
      </form>
      <h2 className="font-display text-3xl">Your briefs</h2>
      {!jobs.length && <p className="text-paper/70">No briefs yet. Vendors in that trade see a brief as soon as you post it.</p>}
      {jobs.map((j) => (
        <a key={j.id} href={`/vendors/${j.id}`} className="card flex flex-wrap items-center justify-between gap-3 p-4 hover:border-gold/40">
          <span>
            <span className="font-semibold">{j.title}</span>
            <span className="block text-sm text-paper/70">
              {j.tradeLabel} · budget {zar(j.budget)}
              {j.eventTitle ? ` · ${j.eventTitle}` : ""}
            </span>
          </span>
          <span className="flex items-center gap-2 text-sm">
            {quotesLabel(j.bidCount)}
            {j.lowestQuote != null ? ` · lowest ${zar(j.lowestQuote)}` : ""}
            <Badge tone={j.status === "open" ? "gold" : "moss"}>{j.status}</Badge>
          </span>
        </a>
      ))}
    </div>
  );
}

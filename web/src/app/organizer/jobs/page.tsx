"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar } from "@/lib/api";
import { Button, Field, Input, Select } from "@/components/ui";

type Job = { id: string; title: string; trade: string; budget: number; status: string };

export default function OrganizerJobs() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [title, setTitle] = useState("Security for doors");
  const [trade, setTrade] = useState("security");
  const [budget, setBudget] = useState("8000");

  async function load() {
    const d = await api<{ jobs: Job[] }>("/api/v1/jobs");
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
        <a href="/organizer/crew" className="text-sm text-gold">Hire Azantix crew</a>
      </div>
      <form
        className="card grid gap-3 p-5 md:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api("/api/v1/organizer/jobs", {
              method: "POST",
              body: JSON.stringify({ title, trade, budget, description: "Posted from the organiser desk." }),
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
            <option value="sound">Sound</option>
            <option value="security">Security</option>
            <option value="lighting">Lighting</option>
            <option value="bar">Bar</option>
          </Select>
        </Field>
        <Field label="Budget ZAR">
          <Input value={budget} onChange={(e) => setBudget(e.target.value)} />
        </Field>
        <Button className="self-end">Post brief</Button>
      </form>
      {jobs.map((j) => (
        <a key={j.id} href={`/vendors/${j.id}`} className="card block p-4">
          {j.title} · {j.trade} · {zar(j.budget)} · {j.status}
        </a>
      ))}
    </div>
  );
}

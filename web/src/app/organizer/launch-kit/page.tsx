"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button, Field, Input } from "@/components/ui";
import { api, zar } from "@/lib/api";
import { kitProblems, type KitAnswers } from "@/lib/launch-kit";
import { launchKitPayload } from "@/lib/event-payload";

type Kit = { id: string; name: string; community: string; checklist: string[]; ticketTypes: { name: string; price: string; quantity: number }[] };

const blank: KitAnswers = { title: "", startDateTime: "", venueName: "", venueAddress: "", city: "Pretoria", capacity: "200", campus: "" };

export default function LaunchKitPage() {
  const [kits, setKits] = useState<Kit[]>([]);
  const [pick, setPick] = useState<string>("");
  const [a, setA] = useState<KitAnswers>(blank);
  const [made, setMade] = useState<{ eventId: string; checklist: string[] } | null>(null);

  useEffect(() => {
    api<{ kits: Kit[] }>("/api/v1/organizer/launch-kit").then((r) => setKits(r.kits)).catch((e) => toast.error(e.message));
  }, []);

  async function create() {
    const p = kitProblems(pick, a);
    if (p.length) return toast.error(p[0]);
    try {
      const r = await api<{ eventId: string; checklist: string[] }>(`/api/v1/organizer/launch-kit/${pick}`, {
        method: "POST",
        body: JSON.stringify(launchKitPayload(pick, a)),
      });
      setMade(r);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const kit = kits.find((k) => k.id === pick);
  const field = (k: keyof KitAnswers, label: string, type = "text") => (
    <Field label={label}>
      <Input type={type} value={a[k] ?? ""} onChange={(e) => setA({ ...a, [k]: e.target.value })} />
    </Field>
  );

  if (made)
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <h1 className="font-display text-4xl">Draft ready</h1>
        <p className="text-paper/70">Check the details, then publish. Before the day:</p>
        <ol className="list-decimal space-y-2 pl-5">{made.checklist.map((c) => <li key={c}>{c}</li>)}</ol>
        <Link className="text-gold underline" href={`/organizer/events/${made.eventId}/edit`}>Review and publish</Link>
      </div>
    );

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/organizer" className="text-sm text-gold">← Organiser</Link>
      <h1 className="font-display text-4xl">Launch kit</h1>
      <p className="text-paper/70">Campus and church events set up in two minutes, with the right tickets and a checklist.</p>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">Choose a kit</legend>
        {kits.map((k) => (
          <label key={k.id} className={`card cursor-pointer space-y-1 p-4 ${pick === k.id ? "ring-2 ring-gold" : ""}`}>
            <input type="radio" name="kit" value={k.id} className="sr-only" checked={pick === k.id} onChange={() => setPick(k.id)} />
            <span className="font-semibold">{k.name}</span>
            <span className="block text-sm text-paper/70">
              {k.ticketTypes.map((t) => `${t.name} ${zar(Number(t.price))}`).join(" · ")}
            </span>
          </label>
        ))}
      </fieldset>
      {kit && (
        <section aria-labelledby="ans" className="card space-y-3 p-5">
          <h2 id="ans" className="font-display text-2xl">{kit.name}</h2>
          {field("title", "Event name")}
          {field("startDateTime", "Starts", "datetime-local")}
          {field("venueName", "Venue")}
          {field("venueAddress", "Address")}
          {field("city", "City")}
          {field("capacity", "How many people fit", "number")}
          {kit.id.startsWith("campus") && field("campus", "University (for example TUT or UP)")}
          <Button onClick={create}>Create draft event</Button>
        </section>
      )}
    </div>
  );
}

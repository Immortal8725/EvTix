"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { PlacePin } from "@/components/place-pin";

type Tier = { name: string; price: string; quantity: string; description: string };

export default function NewEvent() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("nightlife");
  const [venueName, setVenueName] = useState("");
  const [venueAddress, setVenueAddress] = useState("");
  const [city, setCity] = useState("Johannesburg");
  const [startDateTime, setStart] = useState("");
  const [endDateTime, setEnd] = useState("");
  const [ageRestriction, setAge] = useState("none");
  const [bannerImageUrl, setBanner] = useState("");
  const [audience, setAudience] = useState("everyone");
  const [campus, setCampus] = useState("Wits");
  const [activity, setActivity] = useState("");
  const [country, setCountry] = useState("ZA");
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [tiers, setTiers] = useState<Tier[]>([
    { name: "General Admission", price: "250", quantity: "200", description: "Floor access" },
    { name: "VIP", price: "600", quantity: "40", description: "Lounge + skip queue" },
    { name: "Early Bird", price: "180", quantity: "50", description: "Same as GA, first 50" },
  ]);

  function update(i: number, k: keyof Tier, v: string) {
    const next = [...tiers];
    next[i] = { ...next[i], [k]: v };
    setTiers(next);
  }

  async function save(publish: boolean) {
    try {
      const created = await api<{ id: string; slug: string }>("/api/v1/events", {
        method: "POST",
        body: JSON.stringify({
          title,
          description,
          category,
          venueName,
          venueAddress,
          city,
          ...(pin ? { lat: pin.lat, lng: pin.lng } : {}),
          startDateTime: new Date(startDateTime).toISOString(),
          endDateTime: new Date(endDateTime).toISOString(),
          ageRestriction,
          bannerImageUrl,
          audience,
          campus: audience === "campus" ? campus : "",
          activity,
          country,
          ticketTypes: tiers.map((t) => ({
            name: t.name,
            price: Number(t.price),
            quantity: Number(t.quantity),
            description: t.description,
          })),
        }),
      });
      if (publish) {
        await api(`/api/v1/events/${created.id}/publish`, { method: "PUT" });
      }
      toast.success(publish ? "Live on Azantix" : "Saved as draft");
      router.push("/organizer");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="font-display text-4xl">Create event</h1>
      <div className="card space-y-4 p-5">
        <Field label="Title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Description">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Category">
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              {["nightlife", "music", "religious", "community", "sports", "comedy", "festival"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
          <Field label="City">
            <Input value={city} onChange={(e) => setCity(e.target.value)} />
          </Field>
          <Field label="Place">
            <Input value={venueName} onChange={(e) => setVenueName(e.target.value)} />
          </Field>
          <Field label="Who can see it">
            <Select value={audience} onChange={(e) => setAudience(e.target.value)}>
              <option value="everyone">Everyone</option>
              <option value="campus">Campus only</option>
            </Select>
          </Field>
          {audience === "campus" && (
            <Field label="University">
              <Select value={campus} onChange={(e) => setCampus(e.target.value)}>
                {["Wits", "UCT", "UJ", "UKZN", "Stellenbosch", "UP", "UWC", "Rhodes", "UFS", "NWU", "UNISA", "CPUT", "DUT", "TUT", "NMU", "UL"].map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Activity">
            <Select value={activity} onChange={(e) => setActivity(e.target.value)}>
              <option value="">None</option>
              {["soccer", "drama", "singing", "dance", "debate", "choir"].map((name) => (
                <option key={name}>{name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Country">
            <Select value={country} onChange={(e) => setCountry(e.target.value)}>
              <option value="ZA">South Africa · ZAR</option>
              <option value="NG">Nigeria · NGN</option>
              <option value="KE">Kenya · KES</option>
            </Select>
          </Field>
          <div className="md:col-span-2">
            <PlacePin city={city} address={venueAddress} onAddress={setVenueAddress} pin={pin} onPin={setPin} />
          </div>
          <Field label="Starts">
            <Input type="datetime-local" value={startDateTime} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Ends">
            <Input type="datetime-local" value={endDateTime} onChange={(e) => setEnd(e.target.value)} />
          </Field>
          <Field label="Age">
            <Select value={ageRestriction} onChange={(e) => setAge(e.target.value)}>
              <option value="none">All ages</option>
              <option value="18+">18+</option>
              <option value="21+">21+</option>
            </Select>
          </Field>
          <Field label="Banner URL">
            <Input value={bannerImageUrl} onChange={(e) => setBanner(e.target.value)} />
          </Field>
        </div>
        <h2 className="font-display text-2xl">Ticket types</h2>
        {tiers.map((t, i) => (
          <div key={i} className="grid gap-2 rounded-2xl border border-[var(--line)] p-3 md:grid-cols-4">
            <Input value={t.name} onChange={(e) => update(i, "name", e.target.value)} />
            <Input value={t.price} onChange={(e) => update(i, "price", e.target.value)} placeholder="ZAR" />
            <Input value={t.quantity} onChange={(e) => update(i, "quantity", e.target.value)} placeholder="Qty" />
            <Input value={t.description} onChange={(e) => update(i, "description", e.target.value)} />
          </div>
        ))}
        <div className="flex gap-3">
          <Button variant="ghost" onClick={() => save(false)}>
            Save draft
          </Button>
          <Button onClick={() => save(true)}>Publish</Button>
        </div>
      </div>
    </div>
  );
}

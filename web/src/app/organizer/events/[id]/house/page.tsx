"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { Button, Field, Input, Textarea } from "@/components/ui";

type Settings = {
  slug?: string;
  origins?: string[];
  iframe?: string;
  script?: string;
  queueEnabled?: boolean;
  queueStartsAt?: string;
  queueBatchSize?: number;
  queueBatchSeconds?: number;
  sealHoursBefore?: number | null;
  title?: string;
};

export default function HousePage() {
  const { id } = useParams<{ id: string }>();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [origins, setOrigins] = useState("");
  const [iframe, setIframe] = useState("");
  const [script, setScript] = useState("");
  const [queueOn, setQueueOn] = useState(false);
  const [startsAt, setStartsAt] = useState("");
  const [batchSize, setBatchSize] = useState("25");
  const [batchSeconds, setBatchSeconds] = useState("60");
  const [sealHours, setSealHours] = useState("");
  const [section, setSection] = useState("Stalls");
  const [price, setPrice] = useState("350");
  const [rows, setRows] = useState("A:12\nB:12\nC:10");
  const [missing, setMissing] = useState("");

  useEffect(() => {
    if (!getToken()) {
      setMissing("login");
      return;
    }
    const origin = window.location.origin;
    api<Settings>(`/api/v1/events/${id}/embed?webOrigin=${encodeURIComponent(origin)}`)
      .then((embed) => {
        setSlug(embed.slug || "");
        setOrigins((embed.origins || []).join("\n"));
        setIframe(embed.iframe || "");
        setScript(embed.script || "");
      })
      .catch((e) => setMissing(e.message));
    api<{ title: string; queueEnabled?: boolean; queueStartsAt?: string; queueBatchSize?: number; queueBatchSeconds?: number; sealHoursBefore?: number | null }>(
      `/api/v1/events/${id}`,
    )
      .then((event) => {
        setTitle(event.title);
        setQueueOn(!!event.queueEnabled);
        setStartsAt(toLocal(event.queueStartsAt));
        if (event.queueBatchSize) setBatchSize(String(event.queueBatchSize));
        if (event.queueBatchSeconds) setBatchSeconds(String(event.queueBatchSeconds));
        if (typeof event.sealHoursBefore === "number") setSealHours(String(event.sealHoursBefore));
      })
      .catch(() => undefined);
  }, [id]);

  async function saveOrigins() {
    const origin = window.location.origin;
    const list = origins.split("\n").map((line) => line.trim()).filter(Boolean);
    const saved = await api<Settings>(`/api/v1/events/${id}/embed`, {
      method: "PUT",
      body: JSON.stringify({ origins: list, webOrigin: origin }),
    });
    setIframe(saved.iframe || "");
    setScript(saved.script || "");
    setSlug(saved.slug || slug);
    toast.success("Embed list saved");
  }

  async function saveQueue() {
    await api(`/api/v1/events/${id}/queue`, {
      method: "PUT",
      body: JSON.stringify({
        enabled: queueOn,
        startsAt: startsAt ? new Date(startsAt).toISOString() : null,
        batchSize: Number(batchSize),
        batchSeconds: Number(batchSeconds),
      }),
    });
    toast.success(queueOn ? "Drop queue is on" : "Drop queue is off");
  }

  async function saveSeal() {
    await api(`/api/v1/events/${id}/seal`, {
      method: "PUT",
      body: JSON.stringify({ hoursBefore: sealHours.trim() === "" ? null : Number(sealHours) }),
    });
    toast.success(sealHours.trim() === "" ? "Tickets are unsealed" : `QR unseals ${sealHours} hours before doors`);
  }

  async function saveMap() {
    const parsed = rows.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
      const [label, count] = line.split(":");
      return { label: (label || "").trim(), seats: Number(count) };
    });
    await api(`/api/v1/events/${id}/seat-map`, {
      method: "PUT",
      body: JSON.stringify({
        sections: [{ name: section, price: Number(price), colour: "#D4AF37", rows: parsed }],
      }),
    });
    toast.success("Seat map saved");
  }

  if (missing === "login") return <Link href="/login" className="text-gold">Sign in</Link>;
  if (missing) return <p>{missing}</p>;

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">House tools</p>
        <h1 className="font-display text-5xl">{title || "Event"}</h1>
      </div>

      <section className="card space-y-4 p-5">
        <h2 className="font-display text-3xl">Embed the shop</h2>
        <p className="text-sm text-paper/70">
          Only the sites you list can frame this shop. Checkout is the same Peach, Paystack, or M-Pesa path as Azantix.
        </p>
        <Field label="Allowed websites, one origin per line">
          <Textarea value={origins} onChange={(e) => setOrigins(e.target.value)} placeholder="https://theatre.example" />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => saveOrigins().catch((e) => toast.error(e.message))}>Save allow list</Button>
          <Button
            variant="ghost"
            onClick={() => setOrigins((cur) => (cur.includes(window.location.origin) ? cur : `${cur}${cur ? "\n" : ""}${window.location.origin}`))}
          >
            Add this site
          </Button>
        </div>
        <Field label="iframe">
          <Textarea readOnly value={iframe} onFocus={(e) => e.currentTarget.select()} />
        </Field>
        <Field label="script">
          <Textarea readOnly value={script} onFocus={(e) => e.currentTarget.select()} />
        </Field>
        {slug && origins.includes(window.location.origin) && (
          <iframe title="Shop preview" src={`/embed/${slug}?parent=${encodeURIComponent(window.location.origin)}`} className="h-[640px] w-full rounded-2xl border border-[var(--line)]" />
        )}
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="font-display text-3xl">Drop queue</h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={queueOn} onChange={(e) => setQueueOn(e.target.checked)} />
          Hold buyers in a fair queue and let them into checkout in batches
        </label>
        <Field label="Sale opens">
          <Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Batch size">
            <Input value={batchSize} onChange={(e) => setBatchSize(e.target.value)} inputMode="numeric" />
          </Field>
          <Field label="Seconds between batches">
            <Input value={batchSeconds} onChange={(e) => setBatchSeconds(e.target.value)} inputMode="numeric" />
          </Field>
        </div>
        <Button onClick={() => saveQueue().catch((e) => toast.error(e.message))}>Save queue</Button>
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="font-display text-3xl">Sealed tickets</h2>
        <p className="text-sm text-paper/70">Leave this blank to show the QR immediately. The gate refuses a code that is still sealed.</p>
        <Field label="Hours before doors">
          <Input value={sealHours} onChange={(e) => setSealHours(e.target.value)} inputMode="numeric" placeholder="24" />
        </Field>
        <Button onClick={() => saveSeal().catch((e) => toast.error(e.message))}>Save seal</Button>
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="font-display text-3xl">Seat map</h2>
        <p className="text-sm text-paper/70">One section at a time. Rows are written as A:12. Held seats use the same 10 minute timer and cannot be sold twice.</p>
        <Field label="Section">
          <Input value={section} onChange={(e) => setSection(e.target.value)} />
        </Field>
        <Field label="Price">
          <Input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" />
        </Field>
        <Field label="Rows">
          <Textarea value={rows} onChange={(e) => setRows(e.target.value)} />
        </Field>
        <Button variant="ember" onClick={() => saveMap().catch((e) => toast.error(e.message))}>Save seat map</Button>
      </section>
    </div>
  );
}

function toLocal(iso?: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

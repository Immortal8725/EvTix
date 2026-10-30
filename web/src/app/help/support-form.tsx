"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getUser } from "@/lib/api";
import { SUPPORT_TOPICS } from "@/lib/trust";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";

export function SupportForm() {
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [topic, setTopic] = useState("tickets");
  const [message, setMessage] = useState("");
  const [eventId, setEventId] = useState("");
  const [busy, setBusy] = useState(false);
  const [reference, setReference] = useState("");

  useEffect(() => {
    const u = getUser();
    if (u) {
      setName([u.firstName].filter(Boolean).join(" "));
      setContact(u.phone || u.email || "");
    }
    setEventId(new URLSearchParams(window.location.search).get("event") || "");
  }, []);

  async function send() {
    if (!name.trim() || !contact.trim() || message.trim().length < 10) {
      toast.error("Add your name, a phone or email, and a message of at least 10 characters");
      return;
    }
    setBusy(true);
    try {
      const r = await api<{ reference: string }>("/api/v1/help/requests", {
        method: "POST",
        body: JSON.stringify({ name, contact, topic, message, eventId }),
      });
      setReference(r.reference);
      setMessage("");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (reference)
    return (
      <div role="status" className="space-y-2">
        <p className="font-display text-2xl">Thanks, we&apos;ve got it</p>
        <p className="text-paper/85">
          Your reference is <strong>{reference}</strong>. We&apos;ll reply on {contact}. Keep the reference handy if you follow up.
        </p>
        <Button variant="ghost" onClick={() => setReference("")}>Send another message</Button>
      </div>
    );

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Your name">
          <Input value={name} maxLength={120} autoComplete="name" onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Phone or email for our reply">
          <Input value={contact} maxLength={160} autoComplete="email" onChange={(e) => setContact(e.target.value)} />
        </Field>
      </div>
      <Field label="What's it about?">
        <Select value={topic} onChange={(e) => setTopic(e.target.value)}>
          {SUPPORT_TOPICS.map((t) => (
            <option key={t.id} value={t.id}>{t.label}</option>
          ))}
        </Select>
      </Field>
      <Field label="Message">
        <Textarea value={message} maxLength={2000} rows={5} onChange={(e) => setMessage(e.target.value)} placeholder="Include your booking reference if you have one" />
      </Field>
      {eventId && <p className="text-xs text-paper/70">We&apos;ll link this message to the event you came from.</p>}
      <p className="text-xs text-paper/70">We use these details only to answer you (POPIA). Never send card numbers or passwords.</p>
      <Button disabled={busy} onClick={send}>Send to support</Button>
    </div>
  );
}

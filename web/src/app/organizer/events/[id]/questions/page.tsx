"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { KIND_LABELS, questionProblems, type Question, type QuestionKind } from "@/lib/trust";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";

type OrgEvent = { id: string; title: string; ticketTypes?: { id: string; name: string; description?: string }[] };

const blank = (): Question => ({ label: "", kind: "text", options: [], required: false, purpose: "", ticketTypeId: null });

/** Organiser checkout questions. Every question carries a POPIA "why we collect this" note shown to explorers. */
export default function QuestionsPage() {
  const { id } = useParams<{ id: string }>();
  const [event, setEvent] = useState<OrgEvent | null>(null);
  const [qs, setQs] = useState<Question[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!getToken()) return;
    api<{ events: OrgEvent[] }>("/api/v1/organizer/events")
      .then((r) => setEvent(r.events.find((e) => e.id === id) || null))
      .catch(() => undefined);
    api<{ questions: Question[] }>(`/api/v1/events/${id}/questions`)
      .then((r) => setQs(r.questions))
      .catch(() => undefined);
  }, [id]);

  const patch = (i: number, change: Partial<Question>) => setQs((all) => all.map((q, j) => (j === i ? { ...q, ...change } : q)));

  async function save() {
    const problems = questionProblems(qs);
    if (problems.length) {
      toast.error(problems[0]);
      return;
    }
    setBusy(true);
    try {
      const r = await api<{ questions: Question[] }>(`/api/v1/organizer/events/${id}/questions`, {
        method: "PUT",
        body: JSON.stringify({ questions: qs.map((q) => ({ ...q, options: q.kind === "choice" ? q.options.map((o) => o.trim()).filter(Boolean) : [] })) }),
      });
      setQs(r.questions);
      toast.success(r.questions.length ? "Questions saved" : "No questions at checkout");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    try {
      const res = await fetch(`/api/v1/organizer/events/${id}/attendees.csv`, { headers: { Authorization: `Bearer ${getToken()}` } });
      if (!res.ok) throw new Error("We couldn't build the attendee list");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `attendees-${id.slice(0, 8)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (!getToken()) return <Link href="/login" className="text-gold">Sign in</Link>;
  const types = event?.ticketTypes || [];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Checkout questions</p>
        <h1 className="font-display text-4xl">{event?.title || "Your event"}</h1>
        <p className="mt-2 text-paper/80">
          Ask explorers what you need to run the event, like T-shirt size or dietary needs. Only ask what you will use. Explorers see your reason under each question.
        </p>
      </div>

      {qs.map((q, i) => (
        <div key={q.id || `new${i}`} className="card space-y-3 p-5">
          <div className="flex items-center justify-between">
            <p className="font-semibold">Question {i + 1}</p>
            <div className="flex gap-3 text-sm">
              <button type="button" className="underline" disabled={i === 0} onClick={() => setQs((all) => { const c = [...all]; [c[i - 1], c[i]] = [c[i], c[i - 1]]; return c; })}>
                Move up
              </button>
              <button type="button" className="underline" onClick={() => setQs((all) => all.filter((_, j) => j !== i))}>
                Remove
              </button>
            </div>
          </div>
          <Field label="Question">
            <Input value={q.label} maxLength={200} placeholder="e.g. What T-shirt size are you?" onChange={(e) => patch(i, { label: e.target.value })} />
          </Field>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Answer type">
              <Select value={q.kind} onChange={(e) => patch(i, { kind: e.target.value as QuestionKind })}>
                {Object.entries(KIND_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </Select>
            </Field>
            <Field label="Ask explorers of">
              <Select value={q.ticketTypeId || ""} onChange={(e) => patch(i, { ticketTypeId: e.target.value || null })}>
                <option value="">Every ticket type</option>
                {types.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </Select>
            </Field>
            <label className="flex items-center gap-2 self-end pb-3 text-sm">
              <input type="checkbox" checked={q.required} onChange={(e) => patch(i, { required: e.target.checked })} /> Required
            </label>
          </div>
          {q.kind === "choice" && (
            <Field label="Choices, one per line">
              <Textarea value={q.options.join("\n")} onChange={(e) => patch(i, { options: e.target.value.split("\n") })} placeholder={"S\nM\nL\nXL"} />
            </Field>
          )}
          <Field label="Why we collect this (shown to explorers, POPIA)">
            <Input value={q.purpose} maxLength={200} placeholder="e.g. So we print the right size shirts" onChange={(e) => patch(i, { purpose: e.target.value })} />
          </Field>
        </div>
      ))}

      <p className="text-sm text-paper/75">
        Azantix blocks questions about ID numbers, health, religion, race or banking details. Answers are kept with the order and deleted with the explorer&apos;s data.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" disabled={qs.length >= 15} onClick={() => setQs((all) => [...all, blank()])}>
          Add question
        </Button>
        <Button disabled={busy} onClick={save}>Save questions</Button>
        <Button variant="ghost" onClick={download}>Download attendee list (CSV)</Button>
      </div>
    </div>
  );
}

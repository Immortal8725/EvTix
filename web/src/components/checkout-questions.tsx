"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { answerProblems, type Question } from "@/lib/trust";
import { Button, Field, Input, Select } from "@/components/ui";

/** The organiser's questions at checkout. Calls onReady(true) once required answers are saved. */
export function CheckoutQuestions({ orderId, onReady }: { orderId: string; onReady: (ready: boolean) => void }) {
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ questions: Question[]; answered: boolean }>(`/api/v1/orders/${orderId}/questions`)
      .then((r) => {
        setQuestions(r.questions);
        setAnswers(Object.fromEntries(r.questions.map((q) => [q.id || "", q.answer || ""])));
        const done = !r.questions.length || answerProblems(r.questions, Object.fromEntries(r.questions.map((q) => [q.id || "", q.answer || ""]))).length === 0 && r.answered;
        setSaved(done);
        onReady(done || !r.questions.some((q) => q.required));
      })
      .catch(() => {
        setQuestions([]);
        onReady(true);
      });
  }, [orderId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!questions?.length) return null;

  async function save() {
    const problems = answerProblems(questions!, answers);
    if (problems.length) {
      toast.error(problems[0]);
      return;
    }
    setBusy(true);
    try {
      await api(`/api/v1/orders/${orderId}/answers`, { method: "POST", body: JSON.stringify({ answers }) });
      setSaved(true);
      onReady(true);
      toast.success("Answers saved");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const set = (id: string, v: string) => {
    setAnswers((a) => ({ ...a, [id]: v }));
    setSaved(false);
    if (questions.some((q) => q.required)) onReady(false);
  };

  return (
    <div className="card space-y-4 p-5 md:col-span-2">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">From the organiser</p>
        <h2 className="font-display text-2xl">A few questions</h2>
        <p className="text-sm text-paper/75">Only the organiser of this event sees your answers. Each question says why they ask.</p>
      </div>
      {questions.map((q) => {
        const id = q.id || "";
        const label = `${q.label}${q.required ? " *" : " (optional)"}`;
        return (
          <div key={id} className="space-y-1">
            {q.kind === "text" ? (
              <Field label={label}>
                <Input value={answers[id] || ""} maxLength={500} onChange={(e) => set(id, e.target.value)} />
              </Field>
            ) : q.kind === "choice" ? (
              <Field label={label}>
                <Select value={answers[id] || ""} onChange={(e) => set(id, e.target.value)}>
                  <option value="">Choose…</option>
                  {q.options.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </Select>
              </Field>
            ) : (
              <fieldset>
                <legend className="mb-1 text-sm font-medium">{label}</legend>
                <div className="flex gap-2">
                  {["Yes", "No"].map((v) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={answers[id] === v}
                      onClick={() => set(id, v)}
                      className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${answers[id] === v ? "border-gold bg-gold text-ink" : "border-line"}`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            <p className="text-xs text-paper/70">Why we ask: {q.purpose}</p>
          </div>
        );
      })}
      <Button variant={saved ? "ghost" : "gold"} disabled={busy} onClick={save}>
        {saved ? "Answers saved ✓ · update" : "Save answers"}
      </Button>
    </div>
  );
}

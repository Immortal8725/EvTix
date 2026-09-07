"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";

type Job = {
  id: string;
  title: string;
  trade: string;
  budget: number;
  description: string;
  status: string;
  escrowAmount: number;
  bids: { id: string; amount: number; note: string; status: string; vendor: string }[];
  milestones: { id: string; title: string; amount: number; status: string }[];
};

export default function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [job, setJob] = useState<Job | null>(null);
  const [amount, setAmount] = useState("16500");
  const [note, setNote] = useState("Includes a spare mixer.");

  async function load() {
    setJob(await api<Job>(`/api/v1/jobs/${id}`));
  }
  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, [id]);

  if (!job) return <p>Loading brief…</p>;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <p className="text-xs uppercase text-gold">{job.trade}</p>
      <h1 className="font-display text-4xl">{job.title}</h1>
      <p className="text-paper/65">{job.description}</p>
      <p>
        Budget {zar(job.budget)} · status {job.status}
        {Number(job.escrowAmount) > 0 ? ` · escrow ${zar(job.escrowAmount)}` : ""}
      </p>
      <div className="card space-y-2 p-5">
        <h2 className="font-display text-2xl">Bids</h2>
        {job.bids.map((b) => (
          <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] py-2">
            <span>
              {b.vendor} · {zar(b.amount)} · {b.status}
              <span className="block text-xs text-paper/50">{b.note}</span>
            </span>
            {job.status === "open" && (
              <Button
                variant="ghost"
                onClick={async () => {
                  try {
                    await api(`/api/v1/jobs/${id}/award/${b.id}`, { method: "POST" });
                    toast.success("Escrow locked");
                    load();
                  } catch (e) {
                    toast.error((e as Error).message);
                  }
                }}
              >
                Award
              </Button>
            )}
          </div>
        ))}
      </div>
      {!!job.milestones.length && (
        <div className="card space-y-2 p-5">
          <h2 className="font-display text-2xl">Milestones</h2>
          {job.milestones.map((m) => (
            <div key={m.id} className="flex items-center justify-between">
              <span>
                {m.title} · {zar(m.amount)} · {m.status}
              </span>
              {m.status !== "released" && (
                <Button
                  variant="ghost"
                  onClick={async () => {
                    try {
                      await api(`/api/v1/milestones/${m.id}/release`, { method: "POST" });
                      load();
                    } catch (e) {
                      toast.error((e as Error).message);
                    }
                  }}
                >
                  Release
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
      {getToken() && job.status === "open" && (
        <form
          className="card space-y-3 p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api(`/api/v1/jobs/${id}/bids`, {
                method: "POST",
                body: JSON.stringify({ amount, note }),
              });
              toast.success("Bid in");
              load();
            } catch (err) {
              toast.error((err as Error).message);
            }
          }}
        >
          <h2 className="font-display text-2xl">Place a bid</h2>
          <Field label="Amount">
            <Input value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Note">
            <Input value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Button>Submit bid</Button>
        </form>
      )}
    </div>
  );
}

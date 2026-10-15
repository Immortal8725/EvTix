"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, getUser, zar } from "@/lib/api";
import { bidTone, Milestone, quotesLabel } from "@/lib/vendor";
import { Badge, Button, Field, Input } from "@/components/ui";

type OwnerBid = { id: string; amount: number; note: string; status: string; vendor: string; verified: boolean; area?: string; city?: string };
type Job = {
  id: string;
  title: string;
  tradeLabel: string;
  budget: number;
  description: string;
  status: string;
  organiser: string;
  bidCount: number;
  viewer: "public" | "vendor" | "owner" | "admin";
  escrowAmount?: number;
  bids?: OwnerBid[];
  milestones?: Milestone[];
  myBid?: { id: string; amount: number; note: string; status: string };
};

/** One brief. The API decides what each viewer sees: the public a quote count, a vendor their own quote, the owner every quote. */
export default function VendorJobPage() {
  const { id } = useParams<{ id: string }>();
  const [job, setJob] = useState<Job | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [confirmBid, setConfirmBid] = useState<string | null>(null);
  const isVendor = getUser()?.role === "vendor";

  async function load() {
    const j = await api<Job>(`/api/v1/jobs/${id}`);
    setJob(j);
    setAmount((a) => a || String(Math.round(Number(j.budget))));
  }
  useEffect(() => {
    load().catch((e) => toast.error(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!job) return <p>Loading brief…</p>;
  const owner = job.viewer === "owner" || job.viewer === "admin";

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <p className="text-xs uppercase text-gold">{job.tradeLabel}</p>
      <h1 className="font-display text-4xl">{job.title}</h1>
      <p className="text-paper/60">{job.organiser}</p>
      <p className="text-paper/75">{job.description}</p>
      <p>
        Budget {zar(job.budget)} · {quotesLabel(job.bidCount)} · <Badge tone={job.status === "open" ? "gold" : "moss"}>{job.status}</Badge>
        {owner && Number(job.escrowAmount) > 0 ? ` · ${zar(job.escrowAmount)} held` : ""}
      </p>

      {owner && (
        <div className="card space-y-2 p-5">
          <h2 className="font-display text-2xl">Quotes</h2>
          {!job.bids?.length && <p className="text-paper/55">No quotes yet.</p>}
          {job.bids?.map((b) => (
            <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2">
              <span>
                <span className="font-semibold">{b.vendor}</span> · {zar(b.amount)}{" "}
                <Badge tone={bidTone(b.status)}>{b.status}</Badge>
                <span className="block text-xs text-paper/55">
                  {[b.area, b.city].filter(Boolean).join(", ")}
                  {b.verified ? " · verified" : ""}
                  {b.note ? ` · ${b.note}` : ""}
                </span>
              </span>
              {job.status === "open" && b.status === "submitted" && (
                confirmBid === b.id ? (
                  <span className="flex items-center gap-2 text-sm">
                    Accept and hold {zar(b.amount)}?
                    <Button
                      onClick={async () => {
                        try {
                          await api(`/api/v1/jobs/${id}/award/${b.id}`, { method: "POST" });
                          toast.success("Quote accepted. Funds are held until each milestone is released.");
                          setConfirmBid(null);
                          load();
                        } catch (e) {
                          toast.error((e as Error).message);
                        }
                      }}
                    >
                      Accept
                    </Button>
                    <Button variant="ghost" onClick={() => setConfirmBid(null)}>Cancel</Button>
                  </span>
                ) : (
                  <Button variant="ghost" onClick={() => setConfirmBid(b.id)}>Accept quote</Button>
                )
              )}
            </div>
          ))}
        </div>
      )}

      {!!job.milestones?.length && (
        <div className="card space-y-2 p-5">
          <h2 className="font-display text-2xl">Milestones</h2>
          {job.milestones.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-2">
              <span>
                {m.title} · {zar(m.amount)} <Badge tone={bidTone(m.status)}>{m.status === "released" ? "released" : "held"}</Badge>
              </span>
              {owner && m.status !== "released" && (
                <Button
                  variant="ghost"
                  onClick={async () => {
                    try {
                      await api(`/api/v1/milestones/${m.id}/release`, { method: "POST" });
                      toast.success("Released to the vendor");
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

      {job.myBid && (
        <div className="card space-y-1 p-5">
          <h2 className="font-display text-2xl">Your quote</h2>
          <p>
            {zar(job.myBid.amount)} <Badge tone={bidTone(job.myBid.status)}>{job.myBid.status}</Badge>
          </p>
          {job.myBid.note && <p className="text-sm text-paper/65">{job.myBid.note}</p>}
          <Link href="/vendor?tab=bids" className="text-sm text-gold">Edit or withdraw in your vendor portal →</Link>
        </div>
      )}

      {!owner && !job.myBid && job.status === "open" && (
        isVendor ? (
          <form
            className="card space-y-3 p-5"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api(`/api/v1/jobs/${id}/bids`, { method: "POST", body: JSON.stringify({ amount, note }) });
                toast.success("Quote sent");
                load();
              } catch (err) {
                toast.error((err as Error).message);
              }
            }}
          >
            <h2 className="font-display text-2xl">Send a quote</h2>
            <Field label="Your price (R)">
              <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field label="What's included">
              <Input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <Button>Send quote</Button>
          </form>
        ) : (
          <p className="text-sm text-paper/65">
            {getToken() ? "Quoting is for approved vendors." : "Sign in as a vendor to quote."}{" "}
            <Link href="/vendor" className="text-gold">Open the vendor portal →</Link>
          </p>
        )
      )}
    </div>
  );
}

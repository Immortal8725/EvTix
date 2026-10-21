"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui";
import { api, when, zar } from "@/lib/api";
import { StatementRow, statementCsv } from "@/lib/refunds";

type Statement = { organiser: string; events: StatementRow[]; rules: string[]; bankVerified: boolean; generatedAt: string };

export default function PayoutStatement() {
  const [s, setS] = useState<Statement | null>(null);
  useEffect(() => {
    api<Statement>("/api/v1/organizer/payouts/statement").then(setS).catch((e) => toast.error((e as Error).message));
  }, []);

  function download() {
    if (!s) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([statementCsv(s.events)], { type: "text/csv" }));
    a.download = "azantix-statement.csv";
    a.click();
  }

  if (!s) return <p>Loading statement…</p>;
  return (
    <div className="space-y-6">
      <Link href="/organizer/payouts" className="text-sm text-gold">← Payouts</Link>
      <h1 className="font-display text-4xl">Payout statement</h1>
      {!s.bankVerified && <p className="text-gold">Your bank details are not verified yet, so payouts wait.</p>}
      <section className="card space-y-2 p-5" aria-labelledby="how">
        <h2 id="how" className="font-display text-2xl">How you get paid</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-paper/80">
          {s.rules.map((r) => <li key={r}>{r}</li>)}
        </ul>
      </section>
      <Button onClick={download}>Download CSV</Button>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Money per event</caption>
          <thead>
            <tr className="text-paper/70">
              <th scope="col">Event</th><th scope="col">Sold</th><th scope="col">Net sales</th><th scope="col">Refunds</th>
              <th scope="col">Paid out</th><th scope="col">Coming</th><th scope="col">Reserve</th><th scope="col">Next payout</th>
            </tr>
          </thead>
          <tbody>
            {s.events.map((r) => (
              <tr key={r.eventId} className="border-t border-paper/10">
                <th scope="row" className="py-2 font-normal">{r.title}{r.status === "cancelled" ? " (cancelled)" : ""}</th>
                <td>{r.ticketsSold}</td><td>{zar(r.net)}</td><td>{zar(r.refunds)}</td><td>{zar(r.paid)}</td>
                <td>{zar(r.upcoming)}</td><td>{zar(r.reserve)}</td><td>{r.nextPayoutAt ? when(r.nextPayoutAt) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

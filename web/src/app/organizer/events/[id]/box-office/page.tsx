"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, zar } from "@/lib/api";
import { bulkPdfPath, downloadWithToken, reconCsv, type ReconRow } from "@/lib/phoneless";

type Recon = { title: string; rows: ReconRow[]; cashTotal: number; cardTotal: number; note: string };

/** Organiser: box office cash-up per day and seller, plus bulk printing of tickets. */
export default function BoxOfficePage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Recon | null>(null);

  useEffect(() => {
    api<Recon>(`/api/v1/organizer/events/${id}/box-office/reconciliation`).then(setData).catch((e) => toast.error(e.message));
  }, [id]);

  function csv() {
    if (!data) return;
    const url = URL.createObjectURL(new Blob([reconCsv(data.rows)], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "box-office-cash-up.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <h1 className="font-display text-4xl">Box office{data ? ` · ${data.title}` : ""}</h1>
      <p className="text-paper/70">
        Give door sellers the <b>box office</b> role when you add staff. They can sell for cash or card tap in the Azantix Gate app and hand out a printed slip
        or wristband code. Scanners cannot sell.
      </p>
      <div className="flex flex-wrap gap-3">
        <button className="rounded-full bg-action px-4 py-2 font-semibold text-action-fg"
          onClick={() => downloadWithToken(bulkPdfPath(id), getToken(), "azantix-tickets.pdf").catch((e) => toast.error(e.message))}>
          Print all tickets (PDF)
        </button>
        <button className="rounded-full border border-paper/30 px-4 py-2" onClick={csv} disabled={!data}>Download cash-up (CSV)</button>
      </div>
      {data && (
        <div className="card overflow-x-auto p-4">
          <h2 className="font-display text-2xl">Daily cash-up</h2>
          <table className="mt-3 w-full text-sm">
            <thead className="text-left text-paper/70">
              <tr><th>Day</th><th>Seller</th><th>Cash</th><th>Card</th><th>Sales</th><th>Tickets</th></tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.day + r.seller} className="border-t border-paper/10">
                  <td>{r.day}</td><td>{r.seller}</td><td>{zar(r.cash)}</td><td>{zar(r.card)}</td><td>{r.cashSales + r.cardSales}</td><td>{r.tickets}</td>
                </tr>
              ))}
              {!data.rows.length && <tr><td colSpan={6} className="py-3 text-paper/70">No door sales yet.</td></tr>}
            </tbody>
            <tfoot className="font-semibold">
              <tr className="border-t border-paper/20"><td colSpan={2}>Total</td><td>{zar(data.cashTotal)}</td><td>{zar(data.cardTotal)}</td><td /><td /></tr>
            </tfoot>
          </table>
          <p className="mt-3 text-xs text-paper/70">{data.note}</p>
        </div>
      )}
    </div>
  );
}

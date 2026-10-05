"use client";

import { QRCodeSVG } from "qrcode.react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, zar, when } from "@/lib/api";
import { Badge, Button, Field, Input } from "@/components/ui";

type Ticket = {
  id: string;
  bookingReference: string;
  ticketType: string;
  status: string;
  qrData?: string;
  sealed?: boolean;
  unsealsAt?: string;
  seatLabel?: string;
  faceValue?: number;
  resaleCap?: number;
  nfcUid?: string;
  event: { title: string; venueName: string; startDateTime: string; city: string };
};

type Wallet = {
  serialNumber: string;
  description: string;
  ics: string;
  appleWalletHint: string;
  applePassUrl?: string;
  googleSaveUrl?: string;
  signed?: boolean;
  event: { title: string; venueName: string; city: string; startDateTime: string };
};

export default function TicketView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [ask, setAsk] = useState("");

  async function load() {
    const t = await api<Ticket>(`/api/v1/tickets/${id}/qr`);
    setTicket(t);
    if (!ask && t.faceValue) setAsk(String(t.faceValue));
  }

  useEffect(() => {
    load();
    api<Wallet>(`/api/v1/tickets/${id}/wallet`).then(setWallet).catch(() => undefined);
    const i = setInterval(load, 60_000);
    return () => clearInterval(i);
  }, [id]);

  if (!ticket) return <p>Opening ticket…</p>;

  function downloadWallet() {
    if (!wallet) return;
    const blob = new Blob([JSON.stringify(wallet, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${ticket.bookingReference}.evtix-pass.json`;
    a.click();
    const ics = new Blob([wallet.ics], { type: "text/calendar" });
    const b = document.createElement("a");
    b.href = URL.createObjectURL(ics);
    b.download = `${ticket.bookingReference}.ics`;
    b.click();
    toast.success("Pass + calendar invite saved to your downloads");
  }

  return (
    <div className="mx-auto max-w-md space-y-4 text-center">
      <p className="text-xs uppercase tracking-[0.2em] text-gold">{ticket.bookingReference}</p>
      <h1 className="font-display text-4xl">{ticket.event.title}</h1>
      <p className="text-paper/65">
        {when(ticket.event.startDateTime)} · {ticket.event.venueName}, {ticket.event.city}
      </p>
      <Badge tone={ticket.status === "valid" ? "moss" : "mute"}>{ticket.ticketType} · {ticket.status}</Badge>
      {ticket.seatLabel && <p className="text-gold">{ticket.seatLabel}</p>}
      <div className="card mx-auto w-fit p-5">
        {ticket.sealed ? (
          <div className="max-w-xs space-y-2 px-4 py-8">
            <p className="font-display text-3xl">Sealed</p>
            <p className="text-sm text-paper/75">
              The QR opens {ticket.unsealsAt ? when(ticket.unsealsAt) : "closer to the event"}. The gate rejects a code before then.
            </p>
          </div>
        ) : ticket.qrData && ticket.status === "valid" ? (
          <div className="bg-paper p-3">
            <QRCodeSVG value={ticket.qrData} size={240} level="M" />
          </div>
        ) : (
          <p>QR unavailable for this status</p>
        )}
      </div>
      <p className="text-sm text-paper/55">QR rotates every 4 hours. Brightness up. Screenshots of old codes will fail.</p>
      {ticket.nfcUid && (
        <p className="font-mono text-xs text-gold">Wristband · {ticket.nfcUid}</p>
      )}
      <div className="flex flex-col gap-2">
        <Button onClick={downloadWallet} disabled={!wallet}>
          Add to Wallet + calendar
        </Button>
        {wallet?.googleSaveUrl && (
          <a className="text-gold text-sm" href={wallet.googleSaveUrl}>
            Save to Google Wallet
          </a>
        )}
        <p className="text-xs text-paper/45">{wallet?.appleWalletHint}</p>
      </div>
      {ticket.status === "valid" && (
        <div className="card space-y-3 p-5 text-left">
          <h2 className="font-display text-2xl">Official resale</h2>
          <p className="text-sm text-paper/60">
            Capped at {zar(ticket.resaleCap)} (10% above face). Your QR dies the second it sells. Buyer gets a new one.
          </p>
          <Field label="Asking price (ZAR)">
            <Input value={ask} onChange={(e) => setAsk(e.target.value)} inputMode="decimal" />
          </Field>
          <Button
            className="w-full"
            variant="ghost"
            onClick={async () => {
              try {
                const listing = await api<{ id: string }>("/api/v1/tickets/" + id + "/resale", {
                  method: "POST",
                  body: JSON.stringify({ askingPrice: ask }),
                });
                toast.success("Listed. Old QR stays dark until you cancel.");
                router.push(`/resale/${listing.id}`);
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
          >
            List on marketplace
          </Button>
        </div>
      )}
    </div>
  );
}

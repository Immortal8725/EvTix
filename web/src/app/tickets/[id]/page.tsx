"use client";

import { seatText } from "@/lib/seat-plan";
import { Banner } from "@/components/banner";
import { QRCodeSVG } from "qrcode.react";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LoadError, Skeleton } from "@/components/states";
import { toast } from "sonner";
import { api, zar, when } from "@/lib/api";
import { whatsAppHref } from "@/lib/share";
import { clockOffsetMs, liveCode, saCell } from "@/lib/qrsig";
import { Badge, Button, Field, Input } from "@/components/ui";
import { TicketTransport } from "@/components/ticket-shuttle";

type Ticket = {
  id: string;
  bookingReference: string;
  ticketType: string;
  status: string;
  qrData?: string;
  qrFormat?: string;
  rotatingKey?: string;
  serverTime?: string;
  holderName?: string;
  sealed?: boolean;
  unsealsAt?: string;
  seatLabel?: string;
  faceValue?: number;
  resaleCap?: number;
  nfcUid?: string;
  event: { id: string; title: string; venueName: string; startDateTime: string; city: string; bannerImageUrl?: string };
};

type Wallet = {
  serialNumber: string;
  description: string;
  ics: string;
  appleWalletHint: string;
  applePassUrl?: string;
  googleSaveUrl?: string;
  signed?: boolean;
  event: { id: string; title: string; venueName: string; city: string; startDateTime: string };
};

export default function TicketView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [ask, setAsk] = useState("");
  const [claimUrl, setClaimUrl] = useState("");
  const [sendPhone, setSendPhone] = useState("");
  const [sendName, setSendName] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [offset, setOffset] = useState(0);
  const [offline, setOffline] = useState(false);
  const [loadError, setLoadError] = useState("");
  const store = `azantix.ticket.${id}`;

  async function load() {
    try {
      const t = await api<Ticket>(`/api/v1/tickets/${id}/qr?rotating=true`);
      setTicket(t);
      setOffline(false);
      const off = clockOffsetMs(t.serverTime);
      setOffset(off);
      // Keep the ticket (and its rotating key) on this device so the code still draws with no signal at the gate.
      localStorage.setItem(store, JSON.stringify({ ...t, offsetMs: off }));
      if (!ask && t.faceValue) setAsk(String(t.faceValue));
    } catch (e) {
      const saved = localStorage.getItem(store);
      if (!saved) throw e;
      const t = JSON.parse(saved) as Ticket & { offsetMs?: number };
      setTicket(t);
      setOffset(t.offsetMs || 0);
      setOffline(true);
    }
  }

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    load().catch((e) => setLoadError((e as Error).message));
    api<Wallet>(`/api/v1/tickets/${id}/wallet`).then(setWallet).catch(() => undefined);
    const i = setInterval(() => load().catch(() => undefined), 60_000);
    return () => clearInterval(i);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per id; load/send only read state
  }, [id]);

  if (!ticket && loadError)
    return (
      <LoadError
        title="We couldn't open this ticket"
        message={`${loadError}. Once a ticket has opened on this phone it also works with no signal.`}
        onRetry={() => {
          setLoadError("");
          load().catch((e) => setLoadError((e as Error).message));
        }}
      />
    );
  if (!ticket) return <Skeleton lines={5} label="Opening your ticket" />;
  const booking = ticket.bookingReference;
  const live = ticket.rotatingKey && ticket.status === "valid" ? liveCode(ticket.rotatingKey, ticket.id, ticket.event.id, now + offset) : null;

  function downloadCalendar() {
    if (!wallet) return;
    const ics = new Blob([wallet.ics], { type: "text/calendar" });
    const b = document.createElement("a");
    b.href = URL.createObjectURL(ics);
    b.download = `${booking}.ics`;
    b.click();
    toast.success("Calendar invite saved");
  }

  function downloadSignedPass() {
    if (!wallet?.applePassUrl) return;
    window.location.href = wallet.applePassUrl;
  }

  return (
    <div className="mx-auto max-w-md space-y-4 text-center">
      <p className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted">
        <Image src="/azantix-brand-icon.svg" alt="" width={28} height={28} className="shrink-0" unoptimized />
        Azantix ticket
      </p>
      <p className="text-xs uppercase tracking-[0.2em] text-gold">{ticket.bookingReference}</p>
      <div className="overflow-hidden rounded-2xl border border-line">
        <Banner src={ticket.event.bannerImageUrl} title={ticket.event.title} className="h-36" />
      </div>
      <h1 className="font-display text-4xl">{ticket.event.title}</h1>
      <p className="text-paper/70">
        {when(ticket.event.startDateTime)} · {ticket.event.venueName}, {ticket.event.city}
      </p>
      <Badge tone={ticket.status === "valid" ? "moss" : "mute"}>{ticket.ticketType} · {ticket.status}</Badge>
      {ticket.seatLabel && <p className="font-display text-2xl text-gold">{seatText(ticket.seatLabel)}</p>}
      <div className="card mx-auto w-fit p-5">
        {ticket.sealed ? (
          <div className="max-w-xs space-y-2 px-4 py-8">
            <p className="font-display text-3xl text-gold-2">🔒 Sealed</p>
            <p className="text-sm text-paper/75">
              The QR opens {ticket.unsealsAt ? when(ticket.unsealsAt) : "closer to the event"}. The gate rejects a code before then.
            </p>
          </div>
        ) : live ? (
          <div className="bg-paper p-3" aria-live="polite">
            <QRCodeSVG value={live.code} size={240} level="M" aria-label={`Live ticket code, changes in ${live.secondsLeft} seconds`} />
            <div className="mt-2 h-1 w-full overflow-hidden rounded bg-ink/10" aria-hidden="true">
              <div className="h-1 bg-moss transition-all" style={{ width: `${(live.secondsLeft / 30) * 100}%` }} />
            </div>
          </div>
        ) : ticket.qrData && ticket.status === "valid" ? (
          <div className="bg-paper p-3">
            <QRCodeSVG value={ticket.qrData} size={240} level="M" />
          </div>
        ) : (
          <p>QR unavailable for this status</p>
        )}
      </div>
      <p className="text-sm text-paper/70">
        {live
          ? `Live code · new one in ${live.secondsLeft}s. Screenshots stop working within a minute.${offline ? " Offline: saved on this device." : ""}`
          : "Brightness up. Screenshots of old codes will fail."}
      </p>
      {ticket.holderName && <p className="text-sm text-paper/75">Named to {ticket.holderName}</p>}
      <TicketTransport ticketId={ticket.id} eventId={ticket.event.id} />
      {ticket.nfcUid && (
        <p className="font-mono text-xs text-gold">Wristband · {ticket.nfcUid}</p>
      )}
      <div className="flex flex-col gap-2">
        <Button onClick={downloadCalendar} disabled={!wallet}>
          Add to calendar (.ics)
        </Button>
        {wallet?.signed && wallet.applePassUrl && (
          <Button variant="ghost" onClick={downloadSignedPass}>Add the signed pass</Button>
        )}
        {wallet?.signed && wallet.googleSaveUrl && (
          <a className="text-gold text-sm" href={wallet.googleSaveUrl}>
            Save to Google Wallet
          </a>
        )}
      </div>
      {ticket.status === "valid" && (
        <div className="card space-y-3 p-5 text-left">
          <h2 className="font-display text-2xl">Send to a friend</h2>
          <p className="text-sm text-muted">One claim link. Their QR is new. Yours stops working. The price stays inside the resale cap, at R0.</p>
          {claimUrl ? (
            <a className="inline-flex rounded-full bg-[#25D366] px-5 py-2.5 text-sm font-semibold text-[#0B1A10]" href={whatsAppHref(`Your ticket for ${ticket.event.title}: ${claimUrl}`)}>
              Send the claim link
            </a>
          ) : (
            <Button
              variant="ghost"
              onClick={async () => {
                try {
                  const link = await api<{ url: string }>(`/api/v1/tickets/${id}/transfer`, { method: "POST" });
                  setClaimUrl(link.url);
                  toast.success("Claim link is ready");
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
            >
              Create a claim link
            </Button>
          )}
        </div>
      )}
      {ticket.status === "valid" && !offline && (
        <form
          className="card space-y-3 p-5 text-left"
          onSubmit={async (ev) => {
            ev.preventDefault();
            const phone = saCell(sendPhone);
            if (!phone) return toast.error("Enter a valid SA cellphone number");
            if (!window.confirm(`Send this ticket to ${phone}? Your QR stops working straight away.`)) return;
            try {
              const r = await api<{ to: string }>(`/api/v1/tickets/${id}/send`, {
                method: "POST",
                body: JSON.stringify({ phone, holderName: sendName }),
              });
              localStorage.removeItem(store);
              toast.success(`Sent to ${r.to}. Your old QR is dead.`);
              router.push("/tickets");
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}
        >
          <h2 className="font-display text-2xl">Send to a phone number</h2>
          <p className="text-sm text-muted">The ticket moves to their Azantix account, named to them. Your code stops working at every gate.</p>
          <Field label="Their cellphone number">
            <Input value={sendPhone} onChange={(e) => setSendPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="082 123 4567" />
          </Field>
          <Field label="Name on the ticket (optional)">
            <Input value={sendName} onChange={(e) => setSendName(e.target.value)} autoComplete="name" />
          </Field>
          <Button className="w-full" type="submit" variant="ghost">Send ticket</Button>
        </form>
      )}
      {ticket.status === "valid" && (
        <div className="card space-y-3 p-5 text-left">
          <h2 className="font-display text-2xl">Official resale</h2>
          <p className="text-sm text-paper/70">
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

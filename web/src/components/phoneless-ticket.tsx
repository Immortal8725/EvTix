"use client";

import { useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { downloadWithToken, guestProblems, idPrivacyLine, pdfPath } from "@/lib/phoneless";

/** Under each valid ticket: print it, send it by SMS to a basic phone, or name the guest it is for. */
export function PhonelessTicket({ ticketId }: { ticketId: string }) {
  const [open, setOpen] = useState<"" | "sms" | "guest">("");
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [busy, setBusy] = useState(false);

  async function print() {
    try {
      await downloadWithToken(pdfPath(ticketId), getToken(), "azantix-ticket.pdf");
      toast.success("Ticket downloaded. The QR works once, so keep the printout safe.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function sms() {
    setBusy(true);
    try {
      const r = await api<{ message: string; sentTo: string; demoCode?: string }>(`/api/v1/tickets/${ticketId}/sms`, {
        method: "POST",
        body: JSON.stringify({ phone }),
      });
      toast.success(`${r.message} ${r.sentTo}${r.demoCode ? ` · test code ${r.demoCode}` : ""}`);
      setOpen("");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function nameGuest() {
    const problems = guestProblems({ fullName, idNumber, phone });
    if (problems.length) return toast.error(problems[0]);
    setBusy(true);
    try {
      const r = await api<{ message: string }>(`/api/v1/tickets/${ticketId}/guest`, {
        method: "PUT",
        body: JSON.stringify({ fullName, idNumber: idNumber || undefined, phone: phone || undefined }),
      });
      toast.success(r.message);
      setOpen("");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const input = "w-full rounded-lg border border-paper/20 bg-transparent px-3 py-2 text-sm";
  return (
    <div className="space-y-2 border-t border-paper/10 p-4 text-sm">
      <div className="flex flex-wrap gap-2">
        <button className="rounded-full border border-gold/50 px-3 py-1 text-gold" onClick={print}>Print ticket (PDF)</button>
        <button className="rounded-full border border-paper/30 px-3 py-1" onClick={() => setOpen(open === "sms" ? "" : "sms")}>Send as SMS</button>
        <button className="rounded-full border border-paper/30 px-3 py-1" onClick={() => setOpen(open === "guest" ? "" : "guest")}>It&apos;s for someone else</button>
      </div>
      {open === "sms" && (
        <div className="space-y-2">
          <p className="text-paper/70">Works on any phone. The SMS has a door code that staff type in. One entry only.</p>
          <input className={input} placeholder="Phone number (leave empty for yours)" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <button disabled={busy} className="rounded-full bg-action px-4 py-1 font-semibold text-action-fg" onClick={sms}>Send SMS</button>
        </div>
      )}
      {open === "guest" && (
        <div className="space-y-2">
          <p className="text-paper/70">Name the person going. They show their ID at the door and staff let them in.</p>
          <input className={input} placeholder="Guest's full name, as on their ID" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <input className={input} placeholder="ID number or last 4 digits (optional)" inputMode="numeric" value={idNumber} onChange={(e) => setIdNumber(e.target.value)} />
          <p className="text-xs text-paper/70">{idPrivacyLine(idNumber)}</p>
          <input className={input} placeholder="Guest's phone for an SMS ticket (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <button disabled={busy} className="rounded-full bg-action px-4 py-1 font-semibold text-action-fg" onClick={nameGuest}>Save guest</button>
        </div>
      )}
    </div>
  );
}

"use client";

import Link from "next/link";
import { Html5Qrcode } from "html5-qrcode";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, setStaffToken } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";
import { signatureCheck } from "@/lib/qrsig";
import { ActionButton } from "@/components/action-button";

type Result = { valid: boolean; duplicate?: boolean; severity: string; message: string; firstName?: string; ticketType?: string };
type Reentry = { ticketId: string; bookingReference?: string; firstName?: string; firstGate?: string; firstAt?: string; laterGate?: string; laterAt?: string; message: string };
type CacheTicket = { ticketId: string; qrSeed: string; eventId: string; firstName: string; ticketType: string; status: string; scanCount: number; bookingReference: string; unsealsAt?: string; rotatingQr?: boolean };

const CACHE_KEY = "vula.scan.cache";

export default function ScannerPage() {
  const [eventId, setEventId] = useState("");
  const [events, setEvents] = useState<{ id: string; title: string }[]>([]);
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const [result, setResult] = useState<Result | null>(null);
  const [reentries, setReentries] = useState<Reentry[]>([]);
  const [lookup, setLookup] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const cam = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    setStaffToken(null); // each visit unlocks afresh, as before
    api<{ events: { id: string; title: string }[] }>("/api/v1/events")
      .then((d) => setEvents(d.events))
      .catch(() => {});
    const on = () => setOnline(navigator.onLine);
    on();
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
    };
  }, []);

  async function login() {
    const res = await api<{ staffToken: string; role: string; event: { id: string } }>("/api/v1/staff/login", {
      method: "POST",
      body: JSON.stringify({ phone, pin, eventId }),
    });
    setToken(res.staffToken);
    // Kept apart from the signed-in account, so unlocking the scanner never changes your role.
    setStaffToken(res.staffToken);
    const cache = await api<{ tickets: CacheTicket[]; eventKey?: string }>(`/api/v1/scan/cache/${eventId}`);
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache.tickets));
    localStorage.setItem(CACHE_KEY + ".key", cache.eventKey || "");
    toast.success("Offline cache ready");
  }

  async function startCam() {
    if (!box.current) return;
    const scanner = new Html5Qrcode("vula-cam");
    cam.current = scanner;
    await scanner.start(
      { facingMode: "environment" },
      { fps: 12, qrbox: 240 },
      async (text) => {
        await scanner.pause(true);
        await validate(text);
        setTimeout(() => scanner.resume(), 900);
      },
      () => {},
    );
  }

  async function validate(qrData: string) {
    try {
      if (online) {
        const r = await api<Result>("/api/v1/scan/validate", {
          method: "POST",
          body: JSON.stringify({ qrData, gate: "Main", scanMethod: "qr" }),
        });
        setResult(r);
        return;
      }
      const tickets: CacheTicket[] = JSON.parse(localStorage.getItem(CACHE_KEY) || "[]");
      const eventKey = localStorage.getItem(CACHE_KEY + ".key") || "";
      const parts = qrData.split(".");
      const data = parts.slice(1, -1).join(".").split("|");
      const t = tickets.find((x) => x.ticketId === data[0]);
      if (!t) {
        setResult({ valid: false, severity: "red", message: "Unknown ticket (offline)" });
        return;
      }
      if (t.status === "transferred") {
        setResult({ valid: false, severity: "red", message: "This code was replaced after resale" });
        return;
      }
      if (!qrData.startsWith("VULA3.") && t.qrSeed && data[2] && t.qrSeed !== data[2]) {
        setResult({ valid: false, severity: "red", message: "Invalid code: signature check failed" });
        return;
      }
      const sig = signatureCheck(eventKey, t, qrData);
      if (!sig.ok) {
        setResult({ valid: false, severity: "red", message: sig.reason || "Invalid code" });
        return;
      }
      if (t.unsealsAt && new Date(t.unsealsAt).getTime() > Date.now()) {
        setResult({ valid: false, severity: "red", message: "This ticket is still sealed" });
        return;
      }
      if (t.status !== "valid" || t.scanCount > 0) {
        setResult({ valid: false, duplicate: true, severity: "yellow", message: "Already scanned", firstName: t.firstName, ticketType: t.ticketType });
        t.scanCount += 1;
      } else {
        t.status = "used";
        t.scanCount = 1;
        setResult({ valid: true, severity: "green", message: "Welcome in (offline)", firstName: t.firstName, ticketType: t.ticketType });
        const q = JSON.parse(localStorage.getItem("vula.scan.queue") || "[]");
        q.push({ ticketId: t.ticketId, time: Date.now(), scannedAt: new Date().toISOString(), gate: "Main", result: "valid" });
        localStorage.setItem("vula.scan.queue", JSON.stringify(q));
      }
      localStorage.setItem(CACHE_KEY, JSON.stringify(tickets));
    } catch (e) {
      setResult({ valid: false, severity: "red", message: (e as Error).message });
    }
  }

  async function sync() {
    const q = JSON.parse(localStorage.getItem("vula.scan.queue") || "[]");
    if (!q.length) {
      toast.message("Nothing to sync");
      return;
    }
    const r = await api<{ synced: number; reentries?: Reentry[] }>("/api/v1/scan/sync", { method: "POST", body: JSON.stringify({ scans: q }) });
    localStorage.setItem("vula.scan.queue", "[]");
    if (r.reentries?.length) {
      setReentries((cur) => [...(r.reentries || []), ...cur]);
      toast.warning(`Re-entry alert: ${r.reentries.length} ticket${r.reentries.length > 1 ? "s" : ""} let in at two gates`);
    } else {
      toast.success("Offline scans synced");
    }
  }

  const bg = result?.severity === "green" ? "bg-[#2f6a4a]" : result?.severity === "yellow" ? "bg-[#8a6a12]" : result?.severity === "red" ? "bg-[#7a2410]" : "bg-page";

  return (
    <div className={`min-h-screen ${bg} px-4 py-6 text-paper`}>
      <div className="mx-auto max-w-md space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-3xl">Azantix gate</h1>
          <Link href="/door" className="text-sm text-gold">Door till</Link>
          <span className="text-xs">{online ? "Online" : "Offline cache"}</span>
        </div>
        {reentries.length > 0 && (
          <section className="rounded-xl border-2 border-[#d9a520] bg-black/30 p-3 text-sm" aria-live="assertive">
            <p className="font-semibold text-[#f3c74a]">Re-entry alerts ({reentries.length})</p>
            <p className="text-xs opacity-80">The first gate&apos;s admit counts. Check these guests.</p>
            <ul className="mt-2 space-y-1">
              {reentries.map((r, i) => (
                <li key={`${r.ticketId}-${i}`}>{r.message}{r.bookingReference ? ` (${r.bookingReference})` : ""}</li>
              ))}
            </ul>
            <button type="button" className="mt-2 text-xs underline" onClick={() => setReentries([])}>Clear alerts</button>
          </section>
        )}
        {!token ? (
          <div className="space-y-3 rounded-2xl bg-input p-4">
            <Field label="Event">
              <select
                className="w-full rounded-xl border border-[var(--line)] bg-input px-3 py-2.5"
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
              >
                <option value="">Select event</option>
                {events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Staff phone">
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
            <Field label="PIN">
              <Input value={pin} onChange={(e) => setPin(e.target.value)} />
            </Field>
            <Button className="w-full" onClick={() => login().catch((e) => toast.error(e.message))}>
              Unlock scanner
            </Button>
          </div>
        ) : (
          <>
            <div id="vula-cam" ref={box} className="overflow-hidden rounded-2xl bg-black" />
            <Button className="w-full" onClick={() => startCam().catch((e) => toast.error(String(e)))}>
              Start camera
            </Button>
            {result && (
              <div className="rounded-2xl bg-input p-4 text-center">
                <p className="font-display text-4xl">{result.valid ? "IN" : result.duplicate ? "DUPLICATE" : "STOP"}</p>
                <p className="mt-1">{result.firstName} · {result.ticketType}</p>
                <p className="text-sm text-paper/70">{result.message}</p>
              </div>
            )}
            <div className="flex gap-2">
              <Input value={lookup} onChange={(e) => setLookup(e.target.value)} placeholder="Ref or phone" />
              <ActionButton
                variant="paper"
                label="Lookup"
                resetKey={lookup}
                run={async () => {
                  const r = await api<{ found: boolean; firstName?: string; ticketType?: string; status?: string }>("/api/v1/scan/manual-lookup", {
                    method: "POST",
                    body: JSON.stringify({ query: lookup }),
                  });
                  if (!r.found) return { tone: "bad", label: "✗ No match" };
                  toast.message(`${r.firstName} · ${r.ticketType} · ${r.status}`);
                  if (r.status && r.status !== "valid") return { tone: "warn", label: `⚠ ${r.firstName || "Found"} · ${r.status === "used" ? "already in" : r.status}` };
                  return { tone: "ok", label: `Found ✓ ${[r.firstName, r.ticketType].filter(Boolean).join(" · ")}` };
                }}
              />
            </div>
            <Button variant="ghost" className="w-full" onClick={() => sync().catch((e) => toast.error(e.message))}>
              Sync offline queue
            </Button>
            <ActionButton
              variant="ghost"
              className="w-full"
              label="Simulate NFC tap"
              run={async () => {
                const uid = prompt("Wristband UID", "NFC-VLATHABO1") || "";
                if (!uid) return null;
                try {
                  const r = await api<Result>("/api/v1/gate/nfc", {
                    method: "POST",
                    body: JSON.stringify({ nfcUid: uid, gate: "Main" }),
                  });
                  setResult(r);
                  return r;
                } catch (e) {
                  setResult({ valid: false, severity: "red", message: (e as Error).message });
                  throw e;
                }
              }}
            />
          </>
        )}
      </div>
    </div>
  );
}

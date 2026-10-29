"use client";

import { seatText } from "@/lib/seat-plan";
import Link from "next/link";
import { Html5Qrcode } from "html5-qrcode";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, setStaffToken } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui";
import { signatureCheck } from "@/lib/qrsig";
import { ActionButton } from "@/components/action-button";
import { updatedLabel } from "@/lib/door";
import { shouldAutoSync } from "@/lib/reach";

type Result = { valid: boolean; duplicate?: boolean; severity: string; message: string; firstName?: string; ticketType?: string; seatLabel?: string };
type Reentry = { ticketId: string; bookingReference?: string; firstName?: string; firstGate?: string; firstAt?: string; laterGate?: string; laterAt?: string; message: string };
type CacheTicket = { ticketId: string; qrSeed: string; eventId: string; firstName: string; ticketType: string; status: string; scanCount: number; bookingReference: string; unsealsAt?: string; rotatingQr?: boolean; seatLabel?: string };

const CACHE_KEY = "vula.scan.cache";
const SYNC_MS = 30000;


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
  const [held, setHeld] = useState(false); // a result is showing; the camera waits for "Scan next"
  const [lastSync, setLastSync] = useState(0);
  const [, tick] = useState(0);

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
    await refreshCache();
    toast.success("Offline cache ready");
  }

  /** Re-download the ticket list so tickets the organiser added since sign-in are known offline too. */
  async function refreshCache() {
    const cache = await api<{ tickets: CacheTicket[]; eventKey?: string }>(`/api/v1/scan/cache/${eventId}`);
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache.tickets));
    localStorage.setItem(CACHE_KEY + ".key", cache.eventKey || "");
    setLastSync(Date.now());
  }

  useEffect(() => {
    if (!token) return undefined;
    const pull = () => {
      if (navigator.onLine) refreshCache().catch(() => {});
    };
    const timer = setInterval(() => {
      pull();
      tick((n) => n + 1);
    }, SYNC_MS);
    const vis = () => document.visibilityState === "visible" && pull();
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("online", pull);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("online", pull);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, eventId]);

  function scanNext() {
    setResult(null);
    setHeld(false);
    try {
      cam.current?.resume();
    } catch {
      /* camera not started */
    }
  }

  async function startCam() {
    if (!box.current) return;
    const scanner = new Html5Qrcode("vula-cam");
    cam.current = scanner;
    await scanner.start(
      { facingMode: "environment" },
      { fps: 12, qrbox: 240 },
      async (text) => {
        // Hold the result on screen until door staff tap "Scan next"; the paused camera can't read the same code twice.
        scanner.pause(true);
        setResult({ valid: false, severity: "checking", message: "Checking…" });
        setHeld(true);
        await validate(text);
      },
      () => {},
    );
  }

  async function validate(qrData: string) {
    try {
      if (online) {
        try {
          const r = await api<Result>("/api/v1/scan/validate", {
            method: "POST",
            body: JSON.stringify({ qrData, gate: "Main", scanMethod: "qr" }),
          });
          setResult(r);
          return;
        } catch (e) {
          if (!(e instanceof TypeError)) throw e; // a refusal from the server stands; only a dropped connection falls back
        }
      }
      const tickets: CacheTicket[] = JSON.parse(localStorage.getItem(CACHE_KEY) || "[]");
      const eventKey = localStorage.getItem(CACHE_KEY + ".key") || "";
      const parts = qrData.split(".");
      const data = parts.slice(1, -1).join(".").split("|");
      const t = tickets.find((x) => x.ticketId === data[0]);
      if (!t) {
        // Possibly added after the last download: don't refuse, ask staff to update the list or check.
        setResult({ valid: false, severity: "yellow", message: "Not on this device's list yet. Tap Update tickets, or check with a supervisor" });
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
        setResult({ valid: false, duplicate: true, severity: "yellow", message: "Already scanned", firstName: t.firstName, ticketType: t.ticketType, seatLabel: t.seatLabel });
        t.scanCount += 1;
      } else {
        t.status = "used";
        t.scanCount = 1;
        setResult({ valid: true, severity: "green", message: "Welcome in (offline)", firstName: t.firstName, ticketType: t.ticketType, seatLabel: t.seatLabel });
        const q = JSON.parse(localStorage.getItem("vula.scan.queue") || "[]");
        q.push({ ticketId: t.ticketId, time: Date.now(), scannedAt: new Date().toISOString(), gate: "Main", result: "valid" });
        localStorage.setItem("vula.scan.queue", JSON.stringify(q));
      }
      localStorage.setItem(CACHE_KEY, JSON.stringify(tickets));
    } catch (e) {
      setResult({ valid: false, severity: "red", message: (e as Error).message });
    }
  }

  // Signal back: push the offline queue without staff having to remember the button.
  const lastAutoSync = useRef(0);
  useEffect(() => {
    const q = JSON.parse(localStorage.getItem("vula.scan.queue") || "[]");
    if (!shouldAutoSync(q.length, online, lastAutoSync.current)) return;
    lastAutoSync.current = Date.now();
    sync(true).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  async function sync(auto = false) {
    const q = JSON.parse(localStorage.getItem("vula.scan.queue") || "[]");
    if (!q.length) {
      if (!auto) toast.message("Nothing to sync");
      return;
    }
    const r = await api<{ synced: number; reentries?: Reentry[] }>("/api/v1/scan/sync", { method: "POST", body: JSON.stringify({ scans: q }) });
    localStorage.setItem("vula.scan.queue", "[]");
    if (r.reentries?.length) {
      setReentries((cur) => [...(r.reentries || []), ...cur]);
      toast.warning(`Re-entry alert: ${r.reentries.length} ticket${r.reentries.length > 1 ? "s" : ""} let in at two gates`);
    } else {
      toast.success(auto ? `Back online: ${q.length} offline scan${q.length > 1 ? "s" : ""} synced` : "Offline scans synced");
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
              <div className="rounded-2xl bg-input p-4 text-center" aria-live="assertive">
                <p className="font-display text-4xl">
                  {result.severity === "checking" ? "CHECKING…" : result.valid ? "IN" : result.duplicate ? "DUPLICATE" : result.severity === "yellow" ? "CHECK" : "STOP"}
                </p>
                {(result.firstName || result.ticketType) && <p className="mt-1">{[result.firstName, result.ticketType].filter(Boolean).join(" · ")}</p>}
                {result.seatLabel && <p className="mt-1 font-display text-2xl">{seatText(result.seatLabel)}</p>}
                <p className="text-sm text-paper/70">{result.message}</p>
              </div>
            )}
            {held && result?.severity !== "checking" && (
              <Button className="w-full py-6 text-2xl" onClick={scanNext} data-testid="scan-next">
                Scan next ▶
              </Button>
            )}
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="opacity-80">{updatedLabel(lastSync)}</span>
              <ActionButton
                variant="ghost"
                label="Update tickets"
                run={async () => {
                  await refreshCache();
                  return { tone: "ok", label: "Updated ✓" };
                }}
              />
            </div>
            <div className="flex gap-2">
              <Input value={lookup} onChange={(e) => setLookup(e.target.value)} placeholder="Ref or phone" />
              <ActionButton
                variant="paper"
                label="Lookup"
                resetKey={lookup}
                run={async () => {
                  const r = await api<{ found: boolean; firstName?: string; ticketType?: string; status?: string; seatLabel?: string }>("/api/v1/scan/manual-lookup", {
                    method: "POST",
                    body: JSON.stringify({ query: lookup }),
                  });
                  if (!r.found) return { tone: "bad", label: "✗ No match" };
                  toast.message(`${r.firstName} · ${r.ticketType} · ${r.status}`);
                  if (r.status && r.status !== "valid") return { tone: "warn", label: `⚠ ${r.firstName || "Found"} · ${r.status === "used" ? "already in" : r.status}` };
                  return { tone: "ok", label: `Found ✓ ${[r.firstName, r.ticketType, r.seatLabel && `Seat ${r.seatLabel}`].filter(Boolean).join(" · ")}` };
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

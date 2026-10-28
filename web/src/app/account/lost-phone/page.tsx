"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button, Field, Input, Select } from "@/components/ui";

type Status = {
  consentText: string;
  idSaved: boolean;
  idKind?: string | null;
  idLast4?: string | null;
  hasBackupCode: boolean;
  backupCodeSetAt?: string | null;
  backupCode?: string;
};

/** Lost-phone entry: ID or passport (kept only as a one-way fingerprint + last 4) and a personal backup code. */
export default function LostPhonePage() {
  const [s, setS] = useState<Status | null>(null);
  const [kind, setKind] = useState("sa_id");
  const [number, setNumber] = useState("");
  const [consent, setConsent] = useState(false);
  const [shown, setShown] = useState<string | null>(null);

  function take(d: Status) {
    setS(d);
    if (d.backupCode) setShown(d.backupCode);
  }

  useEffect(() => {
    api<Status>("/api/v1/me/id-entry").then(take).catch((e) => toast.error((e as Error).message));
  }, []);

  if (!s) return <p className="text-sm text-paper/70">Loading…</p>;

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Account</p>
        <h1 className="font-display text-4xl">Lost phone entry</h1>
        <p className="mt-1 text-sm text-paper/70">
          If your phone is lost, stolen or flat, gate crew can let you in with your ID card and a personal backup code that only you know.
        </p>
      </div>

      {shown && (
        <div className="card space-y-2 border border-gold p-5">
          <p className="text-sm">Your backup code. Write it down or memorise it. We will not show it again.</p>
          <p className="font-mono text-3xl tracking-[0.3em] text-gold">{shown}</p>
          <p className="text-xs text-paper/60">Never share it with anyone except gate crew while they are holding your ID.</p>
          <Button onClick={() => setShown(null)}>I have saved it</Button>
        </div>
      )}

      {s.idSaved ? (
        <div className="card space-y-3 p-5">
          <p className="text-sm">
            {s.idKind === "passport" ? "Passport" : "SA ID"} ending <span className="font-mono">{s.idLast4}</span> is linked.
            {s.backupCodeSetAt && <> Backup code set {new Date(s.backupCodeSetAt).toLocaleDateString("en-ZA")}.</>}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={async () => {
                if (!confirm("Make a new backup code? The old one stops working.")) return;
                try { take(await api<Status>("/api/v1/me/id-entry/backup-code", { method: "POST" })); } catch (e) { toast.error((e as Error).message); }
              }}
            >
              New backup code
            </Button>
            <Button
              onClick={async () => {
                if (!confirm("Remove your ID and backup code? You will need your phone to get in.")) return;
                try { take(await api<Status>("/api/v1/me/id-entry", { method: "DELETE" })); toast.success("Removed"); } catch (e) { toast.error((e as Error).message); }
              }}
            >
              Remove
            </Button>
          </div>
        </div>
      ) : (
        <form
          className="card space-y-4 p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              take(await api<Status>("/api/v1/me/id-entry", { method: "PUT", body: JSON.stringify({ kind, number, consent }) }));
              setNumber("");
              toast.success("ID saved");
            } catch (err) {
              toast.error((err as Error).message);
            }
          }}
        >
          <Field label="Document">
            <Select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="sa_id">South African ID</option>
              <option value="passport">Passport</option>
            </Select>
          </Field>
          <Field label={kind === "sa_id" ? "ID number (13 digits)" : "Passport number"}>
            <Input value={number} onChange={(e) => setNumber(e.target.value)} inputMode={kind === "sa_id" ? "numeric" : "text"} autoComplete="off" required />
          </Field>
          <label className="flex gap-2 text-sm text-paper/80">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>{s.consentText}</span>
          </label>
          <Button type="submit" disabled={!consent}>Save and get my backup code</Button>
        </form>
      )}
    </div>
  );
}

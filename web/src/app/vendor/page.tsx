"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken, getUser, when, zar } from "@/lib/api";
import {
  bidTone,
  Brief,
  MyBid,
  quotesLabel,
  tradeLabel,
  VENDOR_TRADES,
  VendorOverview,
  WorkJob,
} from "@/lib/vendor";
import { Badge, Button, Field, Input, Select, Textarea, cn } from "@/components/ui";

type Tab = "briefs" | "bids" | "work" | "profile";
const TABS: [Tab, string][] = [
  ["briefs", "Open briefs"],
  ["bids", "My bids"],
  ["work", "Work and payments"],
  ["profile", "Profile"],
];

export default function VendorPortal() {
  const [state, setState] = useState<"loading" | "login" | "apply" | "pending" | "ready">("loading");
  const [me, setMe] = useState<VendorOverview | null>(null);
  const [tab, setTab] = useState<Tab>("briefs");

  async function load() {
    try {
      setMe(await api<VendorOverview>("/api/v1/vendor/me"));
      setState("ready");
    } catch (e) {
      const msg = (e as Error).message;
      if (/waiting for approval/i.test(msg)) setState("pending");
      else setState("apply");
    }
  }

  useEffect(() => {
    if (!getToken()) return setState("login");
    const t = new URLSearchParams(window.location.search).get("tab") as Tab | null;
    if (t && TABS.some(([k]) => k === t)) setTab(t);
    const u = getUser();
    if (u && u.role !== "vendor") return setState(u.roles?.includes("vendor") ? "pending" : "apply");
    load();
  }, []);

  if (state === "loading") return <p className="text-paper/70">Loading your vendor desk…</p>;
  if (state === "login")
    return (
      <p>
        <Link href="/login?next=/vendor" className="text-gold">Sign in</Link> to open the vendor portal.
      </p>
    );
  if (state === "apply") return <Apply />;
  if (state === "pending")
    return (
      <div className="card mx-auto max-w-xl space-y-2 p-6">
        <h1 className="font-display text-3xl">Vendor portal</h1>
        <p className="text-paper/70">
          Your vendor account is waiting for approval, or you are signed in with another role. Switch to your vendor role
          from the account menu once an Azantix admin approves you.
        </p>
      </div>
    );
  if (!me) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-gold">Vendor portal · {me.profile.tradeLabel}</p>
          <h1 className="font-display text-5xl">{me.profile.businessName}</h1>
          <p className="mt-1 text-paper/70">
            {[me.profile.area, me.profile.city].filter(Boolean).join(", ") || "Add your area on the profile tab"}
            {me.profile.verified ? " · Verified" : ""}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Open briefs in your trade" value={String(me.openBriefs)} />
        <Stat label="Quotes waiting" value={String(me.liveBids)} />
        <Stat label="Jobs won" value={String(me.awarded)} />
        <Stat label="Held in escrow" value={zar(me.escrowHeld)} />
        <Stat label="Paid out" value={zar(me.released)} />
      </div>
      <nav className="flex flex-wrap gap-2 border-b border-line pb-2" aria-label="Vendor sections">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={cn(
              "rounded-full px-4 py-1.5 text-sm font-semibold",
              tab === k ? "bg-gold text-ink" : "text-paper/70 hover:text-paper",
            )}
            aria-current={tab === k ? "page" : undefined}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === "briefs" && <Briefs myTrade={me.profile.trade} onChange={load} />}
      {tab === "bids" && <Bids onChange={load} />}
      {tab === "work" && <Work />}
      {tab === "profile" && <Profile me={me} onSaved={setMe} />}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs uppercase tracking-wide text-paper/70">{label}</p>
      <p className="mt-1 font-display text-2xl">{value}</p>
    </div>
  );
}

function Apply() {
  const [name, setName] = useState("");
  const [trade, setTrade] = useState("sound");
  const [city, setCity] = useState("Johannesburg");
  const [done, setDone] = useState(false);
  if (done)
    return (
      <div className="card mx-auto max-w-xl space-y-2 p-6">
        <h1 className="font-display text-3xl">Application sent</h1>
        <p className="text-paper/70">An Azantix admin checks every vendor before they can quote. We&apos;ll let you know on WhatsApp.</p>
      </div>
    );
  return (
    <form
      className="card mx-auto max-w-xl space-y-4 p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api("/api/v1/vendors/apply", { method: "POST", body: JSON.stringify({ businessName: name, trade, city }) });
          setDone(true);
        } catch (err) {
          toast.error((err as Error).message);
        }
      }}
    >
      <h1 className="font-display text-3xl">Quote on event briefs</h1>
      <p className="text-paper/70">
        Sound, lighting, security companies, tents, toilets, generators and more. Organisers post briefs; you quote; funds are
        held until load-in and show are signed off.
      </p>
      <Field label="Business name">
        <Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
      </Field>
      <Field label="Main trade">
        <Select value={trade} onChange={(e) => setTrade(e.target.value)}>
          {VENDOR_TRADES.map(([k, l]) => (
            <option key={k} value={k}>{l}</option>
          ))}
        </Select>
      </Field>
      <Field label="City">
        <Input value={city} onChange={(e) => setCity(e.target.value)} />
      </Field>
      <Button>Apply as a vendor</Button>
    </form>
  );
}

function Briefs({ myTrade, onChange }: { myTrade: string; onChange: () => void }) {
  const [trade, setTrade] = useState(myTrade);
  const [rows, setRows] = useState<Brief[] | null>(null);
  const [quoting, setQuoting] = useState<string | null>(null);

  async function load(t = trade) {
    const d = await api<{ briefs: Brief[] }>(`/api/v1/vendor/briefs${t ? `?trade=${t}` : ""}`);
    setRows(d.briefs);
  }
  useEffect(() => {
    load().catch((e) => toast.error(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trade]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Trade">
          <Select value={trade} onChange={(e) => setTrade(e.target.value)}>
            <option value="">All trades</option>
            {VENDOR_TRADES.map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </Select>
        </Field>
        <p className="pb-2 text-sm text-paper/70">You see how many quotes a brief has, never other vendors&apos; names or prices.</p>
      </div>
      {rows === null && <p className="text-paper/70">Loading briefs…</p>}
      {rows?.length === 0 && <p className="text-paper/70">No open briefs for this trade right now.</p>}
      {rows?.map((b) => (
        <div key={b.id} className="card space-y-2 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs uppercase text-gold">{b.tradeLabel}</p>
              <h2 className="font-display text-2xl">{b.title}</h2>
              <p className="text-sm text-paper/70">
                {b.organiser}
                {b.eventTitle ? ` · ${b.eventTitle}` : ""}
                {b.eventStart ? ` · ${when(b.eventStart)}` : ""}
                {b.city ? ` · ${b.city}` : ""}
              </p>
            </div>
            <div className="text-right">
              <p className="font-semibold">Budget {zar(b.budget)}</p>
              <p className="text-xs text-paper/70">{quotesLabel(b.bidCount)}</p>
            </div>
          </div>
          {b.description && <p className="text-paper/75">{b.description}</p>}
          {b.myBid ? (
            <p className="text-sm">
              <Badge tone={bidTone(b.myBid.status)}>Your quote {zar(b.myBid.amount)}</Badge>{" "}
              <span className="text-paper/70">Change it on the My bids tab.</span>
            </p>
          ) : quoting === b.id ? (
            <QuoteForm
              budget={b.budget}
              onCancel={() => setQuoting(null)}
              onSubmit={async (amount, note) => {
                await api(`/api/v1/jobs/${b.id}/bids`, { method: "POST", body: JSON.stringify({ amount, note }) });
                toast.success("Quote sent. The organiser gets a WhatsApp.");
                setQuoting(null);
                await load();
                onChange();
              }}
            />
          ) : (
            <Button onClick={() => setQuoting(b.id)}>Send a quote</Button>
          )}
        </div>
      ))}
    </div>
  );
}

function QuoteForm({
  budget,
  initialAmount,
  initialNote,
  submitLabel = "Send quote",
  onSubmit,
  onCancel,
}: {
  budget: number;
  initialAmount?: number;
  initialNote?: string;
  submitLabel?: string;
  onSubmit: (amount: string, note: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [amount, setAmount] = useState(String(initialAmount ?? Math.round(Number(budget))));
  const [note, setNote] = useState(initialNote ?? "");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid gap-3 rounded-xl border border-line p-4 md:grid-cols-[180px_1fr_auto]"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await onSubmit(amount, note);
        } catch (err) {
          toast.error((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field label="Your price (R)">
        <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
      </Field>
      <Field label="What's included">
        <Input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Crew, equipment, times" />
      </Field>
      <div className="flex items-end gap-2">
        <Button disabled={busy}>{busy ? "Sending…" : submitLabel}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function Bids({ onChange }: { onChange: () => void }) {
  const [rows, setRows] = useState<MyBid[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  async function load() {
    setRows((await api<{ bids: MyBid[] }>("/api/v1/vendor/bids")).bids);
  }
  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, []);
  if (rows === null) return <p className="text-paper/70">Loading your quotes…</p>;
  if (!rows.length) return <p className="text-paper/70">No quotes yet. Start on the Open briefs tab.</p>;
  return (
    <div className="space-y-3">
      {rows.map((b) => (
        <div key={b.id} className="card space-y-2 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <Link href={`/vendors/${b.jobId}`} className="font-display text-xl hover:text-gold">{b.title}</Link>
              <p className="text-sm text-paper/70">
                {tradeLabel(b.trade)}
                {b.eventTitle ? ` · ${b.eventTitle}` : ""}
                {b.eventStart ? ` · ${when(b.eventStart)}` : ""} · {quotesLabel(b.bidCount)}
              </p>
            </div>
            <div className="text-right">
              <p className="font-semibold">{zar(b.amount)}</p>
              <p className="text-xs text-paper/70">Budget {zar(b.budget)}</p>
            </div>
          </div>
          {b.note && <p className="text-sm text-paper/70">{b.note}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={bidTone(b.status)}>{b.status === "rejected" ? "not chosen" : b.status}</Badge>
            {b.editable && editing !== b.id && confirm !== b.id && (
              <>
                <Button variant="ghost" onClick={() => setEditing(b.id)}>Edit quote</Button>
                <Button variant="ghost" onClick={() => setConfirm(b.id)}>Withdraw</Button>
              </>
            )}
            {confirm === b.id && (
              <span className="flex items-center gap-2 text-sm">
                Withdraw this quote?
                <Button
                  variant="ghost"
                  onClick={async () => {
                    try {
                      await api(`/api/v1/vendor/bids/${b.id}/withdraw`, { method: "POST" });
                      toast.success("Quote withdrawn");
                      setConfirm(null);
                      await load();
                      onChange();
                    } catch (e) {
                      toast.error((e as Error).message);
                    }
                  }}
                >
                  Yes, withdraw
                </Button>
                <Button variant="ghost" onClick={() => setConfirm(null)}>Keep it</Button>
              </span>
            )}
          </div>
          {editing === b.id && (
            <QuoteForm
              budget={b.budget}
              initialAmount={Number(b.amount)}
              initialNote={b.note}
              submitLabel="Save quote"
              onCancel={() => setEditing(null)}
              onSubmit={async (amount, note) => {
                await api(`/api/v1/vendor/bids/${b.id}`, { method: "PUT", body: JSON.stringify({ amount, note }) });
                toast.success("Quote updated");
                setEditing(null);
                await load();
              }}
            />
          )}
        </div>
      ))}
    </div>
  );
}

function Work() {
  const [rows, setRows] = useState<WorkJob[] | null>(null);
  useEffect(() => {
    api<{ jobs: WorkJob[] }>("/api/v1/vendor/work").then((d) => setRows(d.jobs)).catch((e) => toast.error(e.message));
  }, []);
  if (rows === null) return <p className="text-paper/70">Loading your jobs…</p>;
  if (!rows.length) return <p className="text-paper/70">No jobs won yet. When an organiser accepts your quote it shows here.</p>;
  return (
    <div className="space-y-4">
      {rows.map((j) => {
        const paid = j.milestones.filter((m) => m.status === "released").reduce((s, m) => s + Number(m.amount), 0);
        return (
          <div key={j.id} className="card space-y-3 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs uppercase text-gold">{tradeLabel(j.trade)}</p>
                <h2 className="font-display text-2xl">{j.title}</h2>
                <p className="text-sm text-paper/70">
                  {j.eventTitle}
                  {j.eventStart ? ` · ${when(j.eventStart)}` : ""}
                  {j.venue ? ` · ${j.venue}` : ""}
                  {j.city ? `, ${j.city}` : ""}
                </p>
                <p className="mt-1 text-sm">
                  {j.organiser}
                  {j.organiserPhone ? ` · Call or WhatsApp ${j.organiserPhone}` : ""}
                </p>
              </div>
              <div className="text-right">
                <p className="font-semibold">{zar(j.amount)}</p>
                <p className="text-xs text-paper/70">
                  {zar(paid)} paid · {zar(Number(j.amount) - paid)} to come
                </p>
              </div>
            </div>
            <div className="space-y-1">
              {j.milestones.map((m) => (
                <div key={m.id} className="flex items-center justify-between border-t border-line py-2 text-sm">
                  <span>{m.title}</span>
                  <span className="flex items-center gap-2">
                    {zar(m.amount)}
                    <Badge tone={bidTone(m.status)}>{m.status === "released" ? "released to you" : "held"}</Badge>
                  </span>
                </div>
              ))}
            </div>
            <p className="text-xs text-paper/70">The organiser releases each milestone when it&apos;s done. Payouts follow the normal Azantix payout run.</p>
          </div>
        );
      })}
    </div>
  );
}

function Profile({ me, onSaved }: { me: VendorOverview; onSaved: (m: VendorOverview) => void }) {
  const p = me.profile;
  const [f, setF] = useState({
    businessName: p.businessName ?? "",
    trade: p.trade ?? "sound",
    city: p.city ?? "",
    area: p.area ?? "",
    about: p.about ?? "",
    website: p.website ?? "",
    teamSize: p.teamSize == null ? "" : String(p.teamSize),
    vatNumber: p.vatNumber ?? "",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <form
      className="card grid max-w-3xl gap-4 p-6 md:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          onSaved(await api<VendorOverview>("/api/v1/vendor/me", { method: "PUT", body: JSON.stringify(f) }));
          toast.success("Profile saved");
        } catch (err) {
          toast.error((err as Error).message);
        }
      }}
    >
      <Field label="Business name">
        <Input value={f.businessName} onChange={set("businessName")} />
      </Field>
      <Field label="Main trade">
        <Select value={f.trade} onChange={set("trade")}>
          {VENDOR_TRADES.map(([k, l]) => (
            <option key={k} value={k}>{l}</option>
          ))}
        </Select>
      </Field>
      <Field label="City">
        <Input value={f.city} onChange={set("city")} />
      </Field>
      <Field label="Area (shown to organisers)">
        <Input value={f.area} onChange={set("area")} placeholder="e.g. Braamfontein" />
      </Field>
      <Field label="Team size">
        <Input inputMode="numeric" value={f.teamSize} onChange={set("teamSize")} />
      </Field>
      <Field label="VAT number (optional)">
        <Input inputMode="numeric" value={f.vatNumber} onChange={set("vatNumber")} placeholder="4xxxxxxxxx" />
      </Field>
      <div className="md:col-span-2">
        <Field label="Website (https://)">
          <Input value={f.website} onChange={set("website")} />
        </Field>
      </div>
      <div className="md:col-span-2">
        <Field label="About your business">
          <Textarea rows={4} maxLength={1000} value={f.about} onChange={set("about")} />
        </Field>
      </div>
      <div className="md:col-span-2">
        <Button>Save profile</Button>
      </div>
    </form>
  );
}

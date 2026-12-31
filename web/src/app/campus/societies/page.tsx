"use client";

import { InfiniteList } from "@/components/infinite-list";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, getToken } from "@/lib/api";
import { CampusHome, SOCIETY_STATUS, societyNameProblem } from "@/lib/campus-portal";
import { Badge, Button, Field, Input, Textarea } from "@/components/ui";

/** Student societies on your campus. Only verified students can start or join one; member lists stay private. */
export default function SocietiesPage() {
  const [d, setD] = useState<CampusHome | null>(null);
  const [authed, setAuthed] = useState(true);
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      setAuthed(false);
      return;
    }
    api<CampusHome>("/api/v1/campus/societies").then(setD).catch((e) => toast.error(e.message));
  }, []);

  async function run(p: Promise<CampusHome>, done: string) {
    try {
      setD(await p);
      toast.success(done);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (!authed) {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <h1 className="font-display text-5xl">Societies</h1>
        <p><Link href="/login?next=/campus/societies" className="text-gold underline">Sign in</Link> and confirm your student email to see the societies on your campus.</p>
      </div>
    );
  }
  if (!d) return <p>Loading…</p>;
  const problem = name ? societyNameProblem(name) : null;
  const hasPending = d.mine.some((m) => m.status === "pending");

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">{d.campus ? `Campus · ${d.campus}` : "Campus"}</p>
        <h1 className="font-display text-5xl">Societies</h1>
        <p className="mt-2 text-paper/70">Join the societies on your campus and find their events. Societies see how many members they have, never who.</p>
      </div>

      {!d.verified && (
        <div className="card space-y-2 p-5">
          <h2 className="font-display text-2xl">Confirm your student email first</h2>
          <p className="text-paper/70">Societies are for verified students. It takes a minute with your university email.</p>
          <Link href="/campus" className="text-gold">Verify my student email →</Link>
        </div>
      )}

      {d.mine.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs uppercase tracking-[0.2em] text-paper/70">Societies you lead</h2>
          <InfiniteList>
            {d.mine.map((m) => (
            <div key={m.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-semibold">{m.name}</p>
                {m.reason && <p className="text-sm text-danger">{m.reason}</p>}
              </div>
              <div className="flex items-center gap-3">
                <Badge tone={m.status === "approved" ? "moss" : m.status === "pending" ? "gold" : "danger"}>{SOCIETY_STATUS[m.status] ?? m.status}</Badge>
                {m.status !== "rejected" && <Link href={`/campus/societies/${m.id}`} className="text-sm text-gold">Manage →</Link>}
              </div>
            </div>
          ))}
          </InfiniteList>
        </section>
      )}

      {d.verified && (
        <section className="space-y-3">
          <h2 className="text-xs uppercase tracking-[0.2em] text-paper/70">On {d.campus}</h2>
          {!d.societies.length && <p className="text-paper/70">No approved societies yet. Start the first one below.</p>}
          <InfiniteList>
            {d.societies.map((s) => (
            <div key={s.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-semibold">{s.name}</p>
                {s.about && <p className="text-sm text-paper/70">{s.about}</p>}
                <p className="text-xs text-paper/70">{s.members} members · {s.upcoming} upcoming events</p>
              </div>
              {s.lead ? (
                <Badge>You lead this</Badge>
              ) : s.joined ? (
                <Button variant="ghost" onClick={() => run(api(`/api/v1/campus/societies/${s.id}/join`, { method: "DELETE" }), "You left the society")}>Leave</Button>
              ) : (
                <Button onClick={() => run(api(`/api/v1/campus/societies/${s.id}/join`, { method: "POST" }), "Joined")}>Join</Button>
              )}
            </div>
          ))}
          </InfiniteList>
        </section>
      )}

      {d.verified && (
        <section className="card space-y-3 p-5">
          <h2 className="font-display text-2xl">Start a society</h2>
          <p className="text-sm text-paper/70">An Azantix admin checks every new society. Your campus ambassador may endorse it to speed things up.</p>
          {starting || !hasPending ? (
            <>
              <Field label="Society name"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="UCT Amapiano Society" /></Field>
              <Field label="What it's about (optional)"><Textarea value={about} onChange={(e) => setAbout(e.target.value)} maxLength={500} rows={3} /></Field>
              {problem && <p className="text-sm text-danger">{problem}</p>}
              <Button
                disabled={!name || !!problem || hasPending}
                onClick={async () => {
                  await run(api("/api/v1/campus/societies", { method: "POST", body: JSON.stringify({ name, about }) }), "Sent for review");
                  setName("");
                  setAbout("");
                  setStarting(false);
                }}
              >
                Send for review
              </Button>
            </>
          ) : null}
          {hasPending && <p className="text-sm text-paper/70">You already have a society waiting for review.</p>}
        </section>
      )}
    </div>
  );
}

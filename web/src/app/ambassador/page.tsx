"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { AmbassadorDash, ambassadorLink, shortDate } from "@/lib/campus-portal";
import { Badge, Button } from "@/components/ui";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://azantix.co.za";

/** Campus ambassador dashboard. Counts only; the role and campus are set by a super admin. */
export default function AmbassadorPage() {
  const [d, setD] = useState<AmbassadorDash | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api<AmbassadorDash>("/api/v1/ambassador/me").then(setD).catch((e) => setErr(e.message));
  }, []);

  async function copy(text: string) {
    await navigator.clipboard.writeText(text).catch(() => undefined);
    toast.success("Link copied");
  }

  if (err) return <div className="card mx-auto max-w-lg p-5"><h1 className="font-display text-3xl">Campus ambassadors</h1><p>{err}</p></div>;
  if (!d) return <p>Loading…</p>;
  const link = ambassadorLink(SITE, d.code);

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Campus ambassador{d.campus ? ` · ${d.campus}` : ""}</p>
        <h1 className="font-display text-5xl">Your campus</h1>
      </div>

      {!d.assigned ? (
        <div className="card space-y-2 p-5">
          <h2 className="font-display text-2xl">Waiting for your campus</h2>
          <p className="text-paper/70">A super admin still needs to link you to a campus. You&apos;ll see your campus numbers here once that&apos;s done.</p>
        </div>
      ) : (
        <>
          {d.status === "paused" && <p className="text-danger">Your ambassador role is paused. Endorsing is off until a super admin turns it back on.</p>}
          <div className="card space-y-3 p-5">
            <p className="text-xs uppercase tracking-[0.15em] text-paper/60">Your link</p>
            <div className="flex flex-wrap items-center gap-3">
              <code className="rounded-xl border border-line px-3 py-2 text-sm">{link}</code>
              <Button variant="ghost" onClick={() => copy(link)}>Copy</Button>
              <a href={`https://wa.me/?text=${encodeURIComponent(`Campus events on Azantix: ${link}`)}`} target="_blank" rel="noreferrer">
                <Button variant="whatsapp">Share on WhatsApp</Button>
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {[
              ["Verified students", d.verifiedStudents],
              ["Students you brought", d.studentsReferred],
              ["Orders via your link", d.ordersViaLink],
              ["Societies", d.societiesApproved],
              ["Waiting for review", d.societiesPending],
            ].map(([label, v]) => (
              <div key={label as string} className="card p-4">
                <p className="text-xs uppercase tracking-[0.15em] text-paper/60">{label}</p>
                <p className="font-display text-3xl">{v as number}</p>
              </div>
            ))}
          </div>

          <section className="space-y-3">
            <h2 className="text-xs uppercase tracking-[0.2em] text-paper/60">New societies</h2>
            {!d.pending?.length && <p className="text-paper/60">Nothing waiting on {d.campus}.</p>}
            {d.pending?.map((s) => (
              <div key={s.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-semibold">{s.name}</p>
                  {s.about && <p className="text-sm text-paper/70">{s.about}</p>}
                  <p className="text-xs text-paper/60">Sent {shortDate(s.createdAt)}</p>
                </div>
                {s.endorsed ? (
                  <Badge tone="moss">Endorsed</Badge>
                ) : (
                  <Button
                    disabled={d.status !== "active"}
                    onClick={async () => {
                      try {
                        setD(await api<AmbassadorDash>(`/api/v1/ambassador/societies/${s.id}/endorse`, { method: "POST" }));
                        toast.success("Endorsed. An admin makes the final call.");
                      } catch (e) {
                        toast.error((e as Error).message);
                      }
                    }}
                  >
                    Endorse
                  </Button>
                )}
              </div>
            ))}
          </section>

          <section className="space-y-3">
            <h2 className="text-xs uppercase tracking-[0.2em] text-paper/60">Upcoming on campus</h2>
            {!d.events?.length && <p className="text-paper/60">No campus events coming up.</p>}
            {d.events?.map((e) => (
              <div key={e.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-semibold">{e.title}</p>
                  <p className="text-xs text-paper/60">{shortDate(e.startDateTime)}{e.society ? ` · ${e.society}` : ""} · {e.tickets} tickets</p>
                </div>
                <Button variant="ghost" onClick={() => copy(ambassadorLink(SITE, d.code, e.slug))}>Copy event link</Button>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}

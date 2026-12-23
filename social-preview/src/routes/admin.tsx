import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/azantix/shell";
import { gigBy } from "@/lib/azantix/data";
import { zar } from "@/lib/azantix/money";
import {
  ACCOUNT_ROLES,
  EMPTY_AUDIT,
  EMPTY_CLAIMS,
  EMPTY_ESCROWS,
  EMPTY_REQUESTS,
  PROFILE_LABEL,
  ROLE_LABEL,
  sessionPerson,
  useAz,
  type AccountRole,
} from "@/lib/azantix/store";

export const Route = createFileRoute("/admin")({ component: AdminPage });

function AdminPage() {
  const person = useAz(sessionPerson);
  const people = useAz((s) => s.people);
  const requests = useAz((s) => s.requests ?? EMPTY_REQUESTS);
  const audit = useAz((s) => s.audit ?? EMPTY_AUDIT);
  const escrows = useAz((s) => s.escrows ?? EMPTY_ESCROWS);
  const claims = useAz((s) => s.profileClaims ?? EMPTY_CLAIMS);
  const decide = useAz((s) => s.decideRequest);
  const decideProfile = useAz((s) => s.decideProfile);
  const grant = useAz((s) => s.grantRole);
  const revoke = useAz((s) => s.revokeRole);
  const release = useAz((s) => s.releaseEscrow);

  if (!person?.superAdmin) {
    return (
      <Shell>
        <p className="px-4 py-8 text-sm text-muted">Only a superadmin can open this desk. Sign in as 0820000001.</p>
      </Shell>
    );
  }

  const pending = requests.filter((item) => item.status === "pending");
  const pendingProfiles = claims.filter((item) => item.status === "pending");

  return (
    <Shell>
      <div className="space-y-6 px-4 py-5">
        <div>
          <p className="text-xs font-semibold tracking-widest text-gold uppercase">Superadmin</p>
          <h1 className="font-display text-4xl">Desk</h1>
          <Link to="/settings" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-gold">
            Platform rates
          </Link>
        </div>

        <section className="space-y-2">
          <h2 className="font-display text-2xl">Role requests</h2>
          {pending.length === 0 && <p className="text-sm text-muted">None waiting.</p>}
          {pending.map((item) => (
            <div key={item.id} className="rounded-2xl border border-line p-3 text-sm">
              <p className="font-semibold">
                {item.personName} · {ROLE_LABEL[item.role]}
              </p>
              {item.note && <p className="text-muted">{item.note}</p>}
              <div className="mt-2 flex gap-2">
                <button type="button" className="min-h-11 rounded-full bg-gold px-4 text-sm font-semibold text-ink" onClick={() => decide(item.id, true)}>
                  Grant
                </button>
                <button type="button" className="min-h-11 rounded-full border border-line px-4 text-sm" onClick={() => decide(item.id, false)}>
                  Decline
                </button>
              </div>
            </div>
          ))}
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-2xl">Profile checks</h2>
          {pendingProfiles.length === 0 && <p className="text-sm text-muted">No artist, venue, society, or affiliate waiting.</p>}
          {pendingProfiles.map((item) => (
            <div key={item.id} className="rounded-2xl border border-line p-3 text-sm">
              <p className="font-semibold">
                {item.name} · {PROFILE_LABEL[item.kind]}
              </p>
              <p className="text-muted">
                {item.personName} · {item.city}
                {item.detail ? ` · ${item.detail}` : ""}
              </p>
              <p className="mt-1">{item.bio}</p>
              <div className="mt-2 flex gap-2">
                <button type="button" className="min-h-11 rounded-full bg-gold px-4 text-sm font-semibold text-ink" onClick={() => decideProfile(item.id, true)}>
                  Verify
                </button>
                <button type="button" className="min-h-11 rounded-full border border-line px-4 text-sm" onClick={() => decideProfile(item.id, false)}>
                  Decline
                </button>
              </div>
            </div>
          ))}
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-2xl">People</h2>
          {people.map((member) => (
            <article key={member.id} className="rounded-2xl border border-line p-3 text-sm">
              <p className="font-semibold">{member.name}</p>
              <p className="text-muted">{member.phone}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {ACCOUNT_ROLES.filter((role) => role !== "buyer").map((role) => {
                  const held = member.roles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      aria-pressed={held}
                      onClick={() => (held ? revoke(member.id, role as AccountRole) : grant(member.id, role))}
                      className={`min-h-11 rounded-full px-3 text-xs font-semibold ${held ? "bg-gold text-ink" : "border border-line"}`}
                    >
                      {ROLE_LABEL[role]}
                    </button>
                  );
                })}
              </div>
            </article>
          ))}
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-2xl">Escrow</h2>
          {escrows.length === 0 && <p className="text-sm text-muted">Nothing held.</p>}
          {escrows.map((hold) => (
            <div key={hold.id} className="rounded-2xl border border-line p-3 text-sm">
              <p className="font-semibold">
                {hold.crewName} · {gigBy(hold.gigId)?.role} · {hold.status}
              </p>
              <p className="text-muted">
                Charge {zar(hold.organiserCharge)} · crew {zar(hold.crewPayout)} · margin {zar(hold.margin)}
              </p>
              {hold.status === "held" && (
                <button type="button" className="mt-2 min-h-11 rounded-full bg-gold px-4 text-sm font-semibold text-ink" onClick={() => release(hold.id)}>
                  Release now
                </button>
              )}
            </div>
          ))}
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-2xl">Audit trail</h2>
          {audit.length === 0 && <p className="text-sm text-muted">No changes yet.</p>}
          {[...audit].reverse().map((item) => (
            <p key={item.id} className="text-sm">
              <span className="text-muted">{new Date(item.at).toLocaleString("en-ZA")}</span> · {item.actor} · {item.action} · {item.detail}
            </p>
          ))}
        </section>
      </div>
    </Shell>
  );
}

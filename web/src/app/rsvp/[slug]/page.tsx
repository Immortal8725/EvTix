"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Copy,
  MapPin,
  Plus,
  Send,
  Sparkles,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { RatingBadge, RatingsReviews } from "@/components/ratings-reviews";
import { VerifiedBadge } from "@/components/verified-badge";
import { GetDirectionsLink } from "@/components/get-directions-link";
import { WhatsAppAlertLink } from "@/components/whatsapp-alert-link";
import { getToken } from "@/lib/api";
import { restaurantReservationMessage, rsvpInviteMessage, tableConfirmationMessage } from "@/lib/whatsapp";
import {
  addRsvpTable,
  buildInviteUrl,
  decideRsvpGuest,
  fetchRsvpBySlug,
  formatRsvpDate,
  formatSeatSummary,
  groupOffThemeGuests,
  inviteRsvpFriends,
  parseHandlesInput,
  requestRsvpTable,
  respondToRsvp,
  tableActionLabel,
  FREE_STYLE_HELPER,
  POPIA_NOTICE,
  WAITLIST_MESSAGE,
  type RsvpDetailResponse,
  type RsvpTable,
} from "@/lib/rsvp";

type HostTab = "guests" | "requests" | "theme";

export default function RsvpDetailPage() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();

  const slug = typeof params?.slug === "string" ? params.slug : "";
  const code = searchParams.get("code");

  const [data, setData] = useState<RsvpDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Guest RSVP controls
  const [rsvpStatus, setRsvpStatus] = useState<"GOING" | "MAYBE" | "DECLINED">("GOING");
  const [complying, setComplying] = useState<boolean | null>(true);
  const [partySize, setPartySize] = useState(1);
  const [reservationTime, setReservationTime] = useState("");
  const [note, setNote] = useState("");
  const [showName, setShowName] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Host controls
  const [hostTab, setHostTab] = useState<HostTab>("guests");
  const [previewGuestView, setPreviewGuestView] = useState(false);
  const [handlesRaw, setHandlesRaw] = useState("");
  const [newTableName, setNewTableName] = useState("");
  const [newTableCap, setNewTableCap] = useState(8);
  const [newTableOffTheme, setNewTableOffTheme] = useState(false);

  const load = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchRsvpBySlug(slug, code);
      setData(res);
      if (res.myGuest) {
        const st = res.myGuest.rsvpStatus;
        if (st === "GOING" || st === "MAYBE" || st === "DECLINED") setRsvpStatus(st);
        setComplying(res.myGuest.complyingWithTheme ?? true);
        setPartySize(res.myGuest.partySize || 1);
        setReservationTime(res.myGuest.reservationTime || "");
        setNote(res.myGuest.note || "");
        setShowName(res.myGuest.showNameToGuests !== false);
      }
      if (res.isHost && res.pendingRequests.length > 0) {
        setHostTab("requests");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load this RSVP page.");
    } finally {
      setLoading(false);
    }
  }, [slug, code]);

  useEffect(() => {
    load();
  }, [load]);

  function requireSignIn() {
    if (!getToken()) {
      const next = `/rsvp/${encodeURIComponent(slug)}${code ? `?code=${encodeURIComponent(code)}` : ""}`;
      router.push(`/login?next=${encodeURIComponent(next)}`);
      return false;
    }
    return true;
  }

  async function saveRsvp(nextStatus?: "GOING" | "MAYBE" | "DECLINED", nextComplying?: boolean | null) {
    if (!data || !requireSignIn()) return;
    const st = nextStatus ?? rsvpStatus;
    const comp = nextComplying !== undefined ? nextComplying : complying;
    setRsvpStatus(st);
    setComplying(comp);
    setBusyAction("rsvp");
    try {
      const saved = await respondToRsvp(data.gathering.id, {
        rsvpStatus: st,
        complyingWithTheme: data.gathering.themeLabel ? comp : null,
        partySize,
        reservationTime: reservationTime.trim() || null,
        note: note.trim(),
        inviteCode: code || data.gathering.inviteCode || null,
        showNameToGuests: showName,
      });
      if (saved.waitlisted) {
        toast.message(saved.message || WAITLIST_MESSAGE);
      } else {
        toast.success(
          st === "GOING" ? "You're marked as Going!" : st === "MAYBE" ? "Marked as Maybe." : "RSVP updated.",
        );
      }
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save your RSVP.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRequestTable(table: RsvpTable) {
    if (!data || !requireSignIn()) return;
    setBusyAction(`table-${table.id}`);
    try {
      const res = await requestRsvpTable(data.gathering.id, {
        tableId: table.id,
        note: note.trim(),
        inviteCode: code || data.gathering.inviteCode || null,
      });
      if (res.waitlisted) {
        toast.message(res.message || WAITLIST_MESSAGE);
      } else if (data.gathering.seatingMode === "HOST_ASSIGNED") {
        toast.success(`Requested to sit at ${table.name} — the host will confirm shortly.`);
      } else {
        toast.success(`You're seated at ${table.name}!`);
      }
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not request this table.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDecision(guestId: string, action: "APPROVE" | "DECLINE" | "ASSIGN" | "PROMOTE", tableId?: string | null) {
    if (!data) return;
    setBusyAction(`dec-${guestId}`);
    try {
      await decideRsvpGuest(data.gathering.id, guestId, { action, tableId: tableId ?? null });
      toast.success(
        action === "APPROVE"
          ? "Table request approved!"
          : action === "DECLINE"
            ? "Table request declined."
            : action === "PROMOTE"
              ? "Guest promoted to Going."
              : "Table assignment updated.",
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update guest table.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleGroupOffTheme() {
    if (!data) return;
    setBusyAction("group-off-theme");
    try {
      const res = await groupOffThemeGuests(data.gathering.id);
      toast.success(
        res.movedCount > 0
          ? `Moved ${res.movedCount} Free Style guest${res.movedCount === 1 ? "" : "s"} to ${res.table.name}!`
          : `${res.table.name} is ready — no Free Style guests to move yet.`,
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not group Free Style guests.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleInviteFriends() {
    if (!data) return;
    const handles = parseHandlesInput(handlesRaw);
    if (handles.length === 0) {
      toast.error("Enter at least one @handle.");
      return;
    }
    setBusyAction("invite");
    try {
      const res = await inviteRsvpFriends(data.gathering.id, handles);
      setHandlesRaw("");
      if (res.invited.length > 0) {
        toast.success(`Invited ${res.invited.map((h) => "@" + h).join(", ")}!`);
      }
      if (res.notFound.length > 0) {
        toast.message(`Not found: ${res.notFound.map((h) => "@" + h).join(", ")}`);
      }
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send invites.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAddTable(e: React.FormEvent) {
    e.preventDefault();
    if (!data || !newTableName.trim()) {
      toast.error("Enter a table name.");
      return;
    }
    setBusyAction("add-table");
    try {
      await addRsvpTable(data.gathering.id, {
        name: newTableName.trim(),
        capacity: newTableCap,
        offThemeGroup: newTableOffTheme,
      });
      setNewTableName("");
      setNewTableCap(8);
      setNewTableOffTheme(false);
      toast.success("Table added!");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add table.");
    } finally {
      setBusyAction(null);
    }
  }

  async function copyInviteLink() {
    if (!data) return;
    const url = buildInviteUrl(data.gathering.invitePath || `/rsvp/${data.gathering.slug}`);
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Invite link copied!");
    } catch {
      toast.message(url);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 px-4 py-6 pb-24">
        <div className="h-56 animate-pulse rounded-3xl border border-line bg-card" />
        <div className="h-40 animate-pulse rounded-2xl border border-line bg-card" />
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="mx-auto max-w-xl space-y-4 px-4 py-12 text-center">
        <h1 className="font-display text-3xl text-paper">Invite required</h1>
        <p className="text-sm text-muted">{error || "We could not find this gathering."}</p>
        <div className="flex justify-center gap-2 pt-2">
          <Link href="/rsvp" className="inline-flex min-h-10 items-center rounded-full border border-line px-5 text-sm font-semibold text-paper">
            My Parties &amp; Reservations
          </Link>
          <Link href="/login" className="inline-flex min-h-10 items-center rounded-full bg-action px-5 text-sm font-semibold text-action-fg">
            Sign in
          </Link>
        </div>
      </main>
    );
  }

  const { gathering, isHost, tables, guests, pendingRequests, myGuest, stats } = data;
  const inviteUrl = buildInviteUrl(gathering.invitePath || `/rsvp/${gathering.slug}`);
  const showHostWorkspace = isHost && !previewGuestView;

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/rsvp" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-paper">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Parties &amp; Reservations
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {isHost && (
            <button
              type="button"
              onClick={() => setPreviewGuestView((v) => !v)}
              className="inline-flex min-h-9 items-center rounded-full border border-line bg-[var(--surface)] px-3.5 text-xs font-semibold text-paper hover:border-gold"
            >
              {previewGuestView ? "Back to Host Manager" : "Preview Guest View"}
            </button>
          )}
          <button
            type="button"
            onClick={copyInviteLink}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3.5 text-xs font-semibold text-[var(--gold-text)]"
          >
            <Copy className="size-3.5" aria-hidden="true" />
            Copy invite link
          </button>
          <WhatsAppAlertLink
            label={isHost ? "Invite on WhatsApp" : "Share on WhatsApp"}
            text={rsvpInviteMessage({
              title: gathering.title,
              url: inviteUrl,
              eventDateLabel: gathering.eventDate ? formatRsvpDate(gathering.eventDate) : null,
              venueName: gathering.venueName,
              city: gathering.city,
              themeLabel: gathering.themeLabel,
              hostName: gathering.hostName,
              kind: gathering.kind,
            })}
          />
        </div>
      </div>

      {/* Poster & Gathering Hero */}
      <section className="overflow-hidden rounded-3xl border border-line bg-card">
        {gathering.posterUrl && (
          <div className="relative h-56 w-full bg-[var(--surface)] sm:h-72">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={gathering.posterUrl}
              alt={gathering.title}
              className="h-full w-full object-cover"
            />
          </div>
        )}
        <div className="space-y-3 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-xs font-semibold text-[var(--gold-text)]">
              {gathering.kind === "RESTAURANT" ? (
                <>
                  <UtensilsCrossed className="size-3.5" aria-hidden="true" />
                  Restaurant Table Reservations
                </>
              ) : (
                <>
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  Party &amp; RSVP
                </>
              )}
            </span>
            {gathering.themeLabel && (
              <span className="rounded-full border border-gold bg-gold px-3 py-0.5 text-xs font-semibold text-ink">
                Theme: {gathering.themeLabel}
              </span>
            )}
            {gathering.serviceSchedule && (
              <span className="rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-xs font-semibold text-[var(--gold-text)]">
                {gathering.serviceSchedule}
              </span>
            )}
            <span className="rounded-full border border-line bg-[var(--surface)] px-2.5 py-0.5 text-xs text-muted">
              {gathering.visibility === "INVITE_ONLY" ? "Invite-only" : "Public RSVP"}
            </span>
          </div>

          <h1 className="flex flex-wrap items-center gap-2 font-display text-3xl text-paper">
            {gathering.title}
            {gathering.visibility === "PUBLIC" && <VerifiedBadge verified={gathering.isVerified} />}
          </h1>
          {gathering.visibility === "PUBLIC" && (gathering.ratingCount ?? 0) > 0 && (
            <p className="flex">
              <RatingBadge average={gathering.averageRating} count={gathering.ratingCount} label="Rating" />
            </p>
          )}
          {gathering.description && <p className="text-sm text-muted">{gathering.description}</p>}

          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
            {gathering.eventDate && (
              <span className="inline-flex items-center gap-1.5 text-paper">
                <CalendarDays className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                {formatRsvpDate(gathering.eventDate)}
              </span>
            )}
            {(gathering.venueName || gathering.city) && (
              <span className="inline-flex items-center gap-1.5 text-paper">
                <MapPin className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
                {[gathering.venueName, gathering.city].filter(Boolean).join(", ")}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-4 text-[var(--gold-text)]" aria-hidden="true" />
              {stats.goingCount} going · {tables.length} table{tables.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="mt-3">
            <GetDirectionsLink
              latitude={gathering.latitude}
              longitude={gathering.longitude}
              mapsUrl={gathering.mapsUrl}
              venue={gathering.venueName}
              city={gathering.city}
            />
          </div>
        </div>
      </section>

      {showHostWorkspace ? (
        /* ==================== HOST MANAGER (3 CLEAN TABS) ==================== */
        <section className="space-y-4">
          <div className="grid grid-cols-3 gap-1.5 rounded-full border border-line bg-card p-1.5" role="tablist" aria-label="Host Manager">
            {(
              [
                { id: "guests" as const, label: `Guests (${guests.length})` },
                { id: "requests" as const, label: `Requests (${pendingRequests.length})` },
                { id: "theme" as const, label: `Theme & Tables` },
              ]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={hostTab === t.id}
                onClick={() => setHostTab(t.id)}
                className={
                  "inline-flex min-h-10 items-center justify-center rounded-full px-3 text-xs font-semibold transition-colors sm:text-sm " +
                  (hostTab === t.id ? "bg-gold text-ink" : "text-paper hover:bg-[var(--surface)]")
                }
              >
                {t.label}
              </button>
            ))}
          </div>

          {hostTab === "guests" && (
            <div className="space-y-3 rounded-2xl border border-line bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl text-paper">Guest list</h2>
              <p className="text-xs font-semibold text-[var(--gold-text)]">Waitlist: {stats.waitlistCount ?? 0}</p>
                <p className="text-xs text-muted">
                  {stats.goingCount} going · {stats.maybeCount} maybe · {stats.invitedCount} invited
                </p>
              </div>
              {guests.length === 0 ? (
                <p className="text-sm text-muted">No guests yet. Share your invite link or invite friends by @handle.</p>
              ) : (
                <div className="space-y-2.5">
                  {guests.map((g) => (
                    <div
                      key={g.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-[var(--surface)] p-3.5"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-paper">{g.guestName}</span>
                          {g.guestHandle && <span className="text-xs text-muted">@{g.guestHandle}</span>}
                          <span className="rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-[11px] font-semibold text-[var(--gold-text)]">
                            {g.rsvpStatus}
                          </span>
                          {g.partySize > 1 && (
                            <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-paper">
                              Party of {g.partySize}
                            </span>
                          )}
                          {g.complyingWithTheme === true && (
                            <span className="rounded-full bg-action/15 px-2 py-0.5 text-[11px] font-semibold text-paper">
                              Dressing to theme
                            </span>
                          )}
                          {g.complyingWithTheme === false && (
                            <span className="rounded-full border border-gold bg-gold/20 px-2 py-0.5 text-[11px] font-semibold text-[var(--gold-text)]">
                              Doing my own thing
                            </span>
                          )}
                        </div>
                        {(g.reservationTime || g.note) && (
                          <p className="text-xs text-muted">
                            {[g.reservationTime, g.note].filter(Boolean).join(" · ")}
                          </p>
                        )}
                      </div>

                      {g.rsvpStatus === "WAITLIST" && (
                        <button
                          type="button"
                          disabled={busyAction === `dec-${g.id}`}
                          onClick={() => handleDecision(g.id, "PROMOTE")}
                          className="inline-flex min-h-9 items-center rounded-full bg-action px-4 text-xs font-semibold text-action-fg disabled:opacity-60"
                        >
                          Promote to Going
                        </button>
                      )}
                      {tables.length > 0 && (
                        <select
                          aria-label={`Assign table for ${g.guestName}`}
                          value={g.tableId || ""}
                          disabled={busyAction === `dec-${g.id}`}
                          onChange={(e) => handleDecision(g.id, "ASSIGN", e.target.value || null)}
                          className="rounded-xl border border-line bg-[var(--card-bg)] px-3 py-2 text-xs font-semibold text-paper focus:border-gold focus:outline-none"
                        >
                          <option value="">Unassigned</option>
                          {tables.map((tb) => (
                            <option key={tb.id} value={tb.id}>
                              {tb.name} ({tb.seatedSeats}/{tb.capacity})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {hostTab === "requests" && (
            <div className="space-y-3 rounded-2xl border border-line bg-card p-5">
              <h2 className="font-display text-xl text-paper">Table Requests ({pendingRequests.length})</h2>
              {pendingRequests.length === 0 ? (
                <p className="text-sm text-muted">No pending table requests right now.</p>
              ) : (
                <div className="space-y-2.5">
                  {pendingRequests.map((g) => (
                    <div
                      key={g.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/40 bg-[var(--surface)] p-4"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-sm font-semibold text-paper">
                          {g.guestName}{" "}
                          {g.guestHandle && <span className="font-normal text-muted">@{g.guestHandle}</span>}
                        </p>
                        <p className="text-xs text-muted">
                          Wants <span className="font-semibold text-paper">{g.requestedTableName || "a table"}</span>
                          {g.partySize > 1 ? ` · Party of ${g.partySize}` : ""}
                          {g.reservationTime ? ` · ${g.reservationTime}` : ""}
                        </p>
                        {g.note && <p className="text-xs text-muted">&ldquo;{g.note}&rdquo;</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyAction === `dec-${g.id}`}
                          onClick={() => handleDecision(g.id, "APPROVE", g.requestedTableId)}
                          className="inline-flex min-h-9 items-center gap-1 rounded-full bg-action px-4 text-xs font-semibold text-action-fg disabled:opacity-60"
                        >
                          <Check className="size-3.5" aria-hidden="true" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyAction === `dec-${g.id}`}
                          onClick={() => handleDecision(g.id, "DECLINE")}
                          className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line px-4 text-xs font-semibold text-paper hover:border-gold disabled:opacity-60"
                        >
                          <X className="size-3.5" aria-hidden="true" />
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {hostTab === "theme" && (
            <div className="space-y-4">
              {/* Theme Compliance & One-tap Free Styleing */}
              <div className="space-y-3 rounded-2xl border border-gold/40 bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl text-paper">
                      Theme Check{gathering.themeLabel ? ` — ${gathering.themeLabel}` : ""}
                    </h2>
                    <p className="mt-1 text-xs text-muted">
                      Group everyone doing their own thing into one friendly Free Style table with one tap.
                    </p>
                  </div>
                  <div className="flex gap-2 text-xs font-semibold">
                    <span className="rounded-full bg-action/15 px-3 py-1 text-paper">
                      Dressing to theme: {stats.complyingCount}
                    </span>
                    <span className="rounded-full border border-gold/40 bg-gold/15 px-3 py-1 text-[var(--gold-text)]">
                      Free Style: {stats.offThemeCount}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyAction === "group-off-theme"}
                  onClick={handleGroupOffTheme}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-action px-5 text-sm font-semibold text-action-fg disabled:opacity-60"
                >
                  <Sparkles className="size-4" aria-hidden="true" />
                  {busyAction === "group-off-theme"
                    ? "Grouping…"
                    : "Group Free Style guests together"}
                </button>
              </div>

              {/* Invite friends */}
              <div className="space-y-2.5 rounded-2xl border border-line bg-card p-5">
                <h3 className="text-sm font-semibold text-paper">Invite Azantix friends by @handle</h3>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={handlesRaw}
                    onChange={(e) => setHandlesRaw(e.target.value)}
                    placeholder="@thabo, @naledi"
                    className="min-w-0 flex-1 rounded-xl border border-line bg-[var(--surface)] px-3.5 py-2.5 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busyAction === "invite"}
                    onClick={handleInviteFriends}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-action px-5 text-xs font-semibold text-action-fg disabled:opacity-60"
                  >
                    <Send className="size-3.5" aria-hidden="true" />
                    Send invites
                  </button>
                </div>
              </div>

              {/* Add table */}
              <form onSubmit={handleAddTable} className="space-y-3 rounded-2xl border border-line bg-card p-5">
                <h3 className="text-sm font-semibold text-paper">Add a table</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={newTableName}
                    onChange={(e) => setNewTableName(e.target.value)}
                    placeholder="e.g. Uni Friends or VIP Booth"
                    className="min-w-0 flex-1 rounded-xl border border-line bg-[var(--surface)] px-3.5 py-2.5 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
                  />
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={newTableCap}
                    onChange={(e) => setNewTableCap(Math.max(1, Number(e.target.value) || 1))}
                    aria-label="Table seats"
                    className="w-20 rounded-xl border border-line bg-[var(--surface)] px-3 py-2.5 text-center text-sm text-paper focus:border-gold focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busyAction === "add-table"}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-action px-4 text-xs font-semibold text-action-fg disabled:opacity-60"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                    Add table
                  </button>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={newTableOffTheme}
                    onChange={(e) => setNewTableOffTheme(e.target.checked)}
                    className="accent-[var(--gold)]"
                  />
                  Mark as Free Style table
                </label>
              </form>
            </div>
          )}
        </section>
      ) : (
        /* ==================== GUEST VIEW ==================== */
        <section className="space-y-4 rounded-2xl border border-line bg-card p-5">
          <div>
            <h2 className="font-display text-2xl text-paper">
              {gathering.kind === "RESTAURANT" ? "Your Table Reservation" : "Your RSVP"}
            </h2>
            {myGuest?.tableName && (
              <p className="mt-1 text-xs font-semibold text-[var(--gold-text)]">
                You&apos;re seated at {myGuest.tableName}
              </p>
            )}
          </div>

          {/* 2-tap Going / Maybe / Can't make it */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "GOING" as const, label: "Going" },
                { id: "MAYBE" as const, label: "Maybe" },
                { id: "DECLINED" as const, label: "Can't make it" },
              ]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={busyAction === "rsvp"}
                onClick={() => saveRsvp(opt.id)}
                className={
                  "min-h-11 rounded-xl border px-3 text-sm font-semibold transition-colors " +
                  (rsvpStatus === opt.id && myGuest
                    ? "border-action bg-action text-action-fg"
                    : rsvpStatus === opt.id
                      ? "border-gold bg-gold/15 text-paper"
                      : "border-line bg-[var(--surface)] text-paper hover:border-gold")
                }
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Dress code / Theme compliance toggle */}
          {gathering.themeLabel && (
            <div className="space-y-2 rounded-xl border border-gold/30 bg-[var(--surface)] p-4">
              <p className="text-sm font-semibold text-paper">
                Dress code: <span className="text-[var(--gold-text)]">{gathering.themeLabel}</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busyAction === "rsvp"}
                  onClick={() => saveRsvp(rsvpStatus, true)}
                  className={
                    "min-h-10 rounded-xl border px-3 text-xs font-semibold transition-colors " +
                    (complying === true
                      ? "border-action bg-action text-action-fg"
                      : "border-line bg-[var(--card-bg)] text-paper hover:border-gold")
                  }
                >
                  Dressing to theme
                </button>
                <button
                  type="button"
                  disabled={busyAction === "rsvp"}
                  onClick={() => saveRsvp(rsvpStatus, false)}
                  className={
                    "min-h-10 rounded-xl border px-3 text-xs font-semibold transition-colors " +
                    (complying === false
                      ? "border-gold bg-gold text-ink"
                      : "border-line bg-[var(--card-bg)] text-paper hover:border-gold")
                  }
                >
                  Doing my own thing
                </button>
              </div>
              <p className="text-xs text-muted">
                Doing your own thing? No stress — the host can group you with the <span className="font-semibold text-paper">Free Style</span> crew.
              </p>
            </div>
          )}

          {/* Optional party size / time / note */}
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-muted">Party size</span>
              <input
                type="number"
                min={1}
                max={20}
                value={partySize}
                onChange={(e) => setPartySize(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-xl border border-line bg-[var(--surface)] px-3 py-2 text-sm text-paper focus:border-gold focus:outline-none"
              />
            </label>
            {gathering.kind === "RESTAURANT" && (
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-muted">Preferred time</span>
                <input
                  type="text"
                  value={reservationTime}
                  onChange={(e) => setReservationTime(e.target.value)}
                  placeholder="e.g. Sat 19:30"
                  className="w-full rounded-xl border border-line bg-[var(--surface)] px-3 py-2 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
                />
              </label>
            )}
            <label className={gathering.kind === "RESTAURANT" ? "block space-y-1" : "block space-y-1 sm:col-span-2"}>
              <span className="text-xs font-semibold text-muted">Note to host (optional)</span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Dietary needs, arriving at 7pm…"
                className="w-full rounded-xl border border-line bg-[var(--surface)] px-3 py-2 text-sm text-paper placeholder:text-muted focus:border-gold focus:outline-none"
              />
            </label>
          </div>

          <label className="flex items-start gap-2 rounded-xl border border-line bg-[var(--surface)] p-3 text-sm text-paper">
            <input
              type="checkbox"
              checked={showName}
              onChange={(e) => setShowName(e.target.checked)}
              className="mt-0.5 accent-[var(--gold)]"
            />
            <span>
              <span className="block font-semibold">Show my name &amp; table to other guests</span>
              <span className="mt-0.5 block text-xs text-muted">{POPIA_NOTICE}</span>
            </span>
          </label>

          {myGuest?.rsvpStatus === "WAITLIST" && (
            <p className="rounded-xl border border-gold/40 bg-gold/10 px-3 py-2 text-sm font-semibold text-[var(--gold-text)]">
              {WAITLIST_MESSAGE}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            {myGuest && myGuest.rsvpStatus !== "DECLINED" && (
              <WhatsAppAlertLink
                variant="outline"
                label={
                  gathering.kind === "RESTAURANT"
                    ? "Share / Confirm on WhatsApp"
                    : myGuest.tableName
                      ? "Share table confirmation"
                      : "Alert on WhatsApp"
                }
                text={
                  gathering.kind === "RESTAURANT"
                    ? restaurantReservationMessage({
                        venueName: gathering.shopName || gathering.venueName || gathering.title,
                        url: inviteUrl,
                        date: myGuest.reservationTime || (gathering.eventDate ? formatRsvpDate(gathering.eventDate) : null),
                        partySize: myGuest.partySize,
                        tableName: myGuest.tableName,
                      })
                    : tableConfirmationMessage({
                        title: gathering.title,
                        url: inviteUrl,
                        tableName: myGuest.tableName,
                        status: myGuest.rsvpStatus,
                        partySize: myGuest.partySize,
                        eventDateLabel: gathering.eventDate ? formatRsvpDate(gathering.eventDate) : null,
                        reservationTime: myGuest.reservationTime,
                        venueName: gathering.venueName,
                        city: gathering.city,
                        kind: gathering.kind,
                      })
                }
              />
            )}
            <button
              type="button"
              disabled={busyAction === "rsvp"}
              onClick={() => saveRsvp()}
              className="inline-flex min-h-10 items-center rounded-full bg-action px-5 text-xs font-semibold text-action-fg disabled:opacity-60"
            >
              {busyAction === "rsvp" ? "Saving…" : "Save RSVP details"}
            </button>
          </div>
        </section>
      )}

      {/* ==================== TABLES GRID (VISIBLE TO BOTH GUESTS & HOST) ==================== */}
      {tables.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl text-paper">Tables</h2>
            <p className="text-xs text-muted">See where your friends are seated &amp; request to join them</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {tables.map((t) => {
              const isSeatedHere = myGuest?.tableId === t.id;
              const isRequestedHere = myGuest?.requestedTableId === t.id && myGuest?.requestStatus === "PENDING";
              const isFull = t.remainingSeats <= 0;

              return (
                <article
                  key={t.id}
                  className={
                    "flex flex-col justify-between rounded-2xl border p-4 " +
                    (t.offThemeGroup
                      ? "border-gold/60 bg-gold/5"
                      : "border-line bg-card")
                  }
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-paper">{t.name}</h3>
                        <p className="text-xs text-muted">{formatSeatSummary(t.seatedSeats, t.capacity)}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {t.offThemeGroup && (
                          <span className="rounded-full border border-gold bg-gold/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--gold-text)]">
                            Free Style
                          </span>
                        )}
                        {t.friendsHereCount > 0 && (
                          <span className="rounded-full bg-gold px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                            {t.friendsHereCount === 1
                              ? "Friend here"
                              : `${t.friendsHereCount} friends here`}
                          </span>
                        )}
                      </div>
                    </div>

                    {t.guests.length === 0 ? (
                      <p className="text-xs text-muted">Open table — no one seated yet.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {t.guests.map((gu) => (
                          <span
                            key={gu.id}
                            className={
                              "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs " +
                              (gu.isFriend
                                ? "border-gold bg-gold/15 font-semibold text-[var(--gold-text)]"
                                : "border-line bg-[var(--surface)] text-paper")
                            }
                          >
                            {gu.guestName}
                            {gu.partySize > 1 ? ` (+${gu.partySize - 1})` : ""}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {!showHostWorkspace && (
                    <div className="mt-4">
                      {isSeatedHere ? (
                        <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-action/15 px-4 text-xs font-semibold text-paper">
                          <Check className="size-3.5 text-action" aria-hidden="true" />
                          Seated here
                        </span>
                      ) : isRequestedHere ? (
                        <span className="inline-flex min-h-9 items-center rounded-full border border-gold/40 bg-gold/10 px-4 text-xs font-semibold text-[var(--gold-text)]">
                          Request pending host approval
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isFull || busyAction === `table-${t.id}`}
                          onClick={() => handleRequestTable(t)}
                          className="inline-flex min-h-9 items-center rounded-full bg-action px-4 text-xs font-semibold text-action-fg disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isFull
                            ? "Table full"
                            : busyAction === `table-${t.id}`
                              ? "Requesting…"
                              : tableActionLabel(gathering.seatingMode, t.friendsHereCount)}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}
      {gathering.visibility === "PUBLIC" && (
        <RatingsReviews
          path={"/api/v1/rsvp/" + encodeURIComponent(gathering.slug) + "/ratings"}
          subjectName={gathering.title}
          kind="gathering"
        />
      )}
    </main>
  );
}

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { artistBy, eventBy, gigBy, venueBy } from "./data";
import { crewSplit, ticketTotal, type MarginPaidBy } from "./money";

export type AccountRole = "buyer" | "organizer" | "crew" | "vendor" | "scanner";

export const ACCOUNT_ROLES: AccountRole[] = ["buyer", "organizer", "crew", "vendor", "scanner"];

export const ROLE_LABEL: Record<AccountRole, string> = {
  buyer: "Buyer",
  organizer: "Organiser",
  crew: "Crew",
  vendor: "Vendor",
  scanner: "Gate",
};

export const ROLE_HOME: Record<AccountRole, "/" | "/explore" | "/gigs" | "/vendors" | "/gate" | "/plan"> = {
  buyer: "/",
  organizer: "/plan",
  crew: "/gigs",
  vendor: "/vendors",
  scanner: "/gate",
};

export type Person = {
  id: string;
  name: string;
  phone: string;
  pin: string;
  roles: AccountRole[];
  activeRole: AccountRole;
  superAdmin: boolean;
};

export type GigResponse = {
  kind: "interest" | "bid";
  amount?: number;
  note: string;
  personId?: string;
  personName?: string;
};

export type Settings = {
  crewMarginPercent: number;
  crewMarginPaidBy: MarginPaidBy;
  ticketFeePercent: number;
  escrowReleaseHours: number;
};

export type Pass = {
  id: string;
  code: string;
  eventSlug: string;
  buyerId: string;
  buyerName: string;
  paid: number;
  fee: number;
  status: "valid" | "used";
  boughtAt: number;
};

export type EscrowHold = {
  id: string;
  gigId: string;
  crewId: string;
  crewName: string;
  organiserCharge: number;
  crewPayout: number;
  margin: number;
  status: "held" | "released";
  createdAt: number;
  releaseAt: number;
};

export type AuditEntry = {
  id: string;
  at: number;
  actor: string;
  action: string;
  detail: string;
};

export type RoleRequest = {
  id: string;
  personId: string;
  personName: string;
  role: AccountRole;
  note: string;
  status: "pending" | "approved" | "declined";
};

export type WrittenReview = {
  id: string;
  author: string;
  rating: number;
  text: string;
};

export type Note = { id: string; text: string; at: number; read: boolean };

export type StallBooking = {
  id: string;
  stallSlug: string;
  stallName: string;
  eventSlug: string;
  byName: string;
  at: number;
};

export type OwnStall = { ownerId: string; name: string; city: string; offer: string; rate: number };

export type ProfileKind = "artist" | "venue" | "society" | "affiliate";

export const PROFILE_LABEL: Record<ProfileKind, string> = {
  artist: "Artist",
  venue: "Venue",
  society: "Society",
  affiliate: "Affiliate",
};

export const PROFILE_PHOTO: Record<ProfileKind, string> = {
  artist: "/media/thandiwe.jpg",
  venue: "/media/glass-hall.jpg",
  society: "/media/festival.jpg",
  affiliate: "/media/market.jpg",
};

export type BadgeKind = ProfileKind | "organizer" | "crew" | "vendor" | "scanner" | "superadmin";

export type ProfileClaim = {
  id: string;
  kind: ProfileKind;
  personId: string;
  personName: string;
  slug: string;
  name: string;
  city: string;
  detail: string;
  bio: string;
  status: "pending" | "verified" | "declined";
};

export const EMPTY_CLAIMS: ProfileClaim[] = [];

const SEED_PEOPLE: Person[] = [
  {
    id: "thandi",
    name: "Thandi Mokoena",
    phone: "0820000001",
    pin: "1234",
    roles: ["buyer", "organizer", "crew", "vendor", "scanner"],
    activeRole: "buyer",
    superAdmin: true,
  },
];

const defaults: Settings = {
  crewMarginPercent: 10,
  crewMarginPaidBy: "organiser",
  ticketFeePercent: 6,
  escrowReleaseHours: 24,
};

export const EMPTY_PASSES: Pass[] = [];
export const EMPTY_ESCROWS: EscrowHold[] = [];
export const EMPTY_AUDIT: AuditEntry[] = [];
export const EMPTY_REQUESTS: RoleRequest[] = [];
export const EMPTY_NOTES: Note[] = [];
export const EMPTY_REVIEWS: WrittenReview[] = [];
export const EMPTY_BOOKINGS: StallBooking[] = [];

type AzState = {
  going: Record<string, boolean>;
  interested: Record<string, boolean>;
  likes: Record<string, boolean>;
  follows: Record<string, boolean>;
  saved: Record<string, boolean>;
  tickets: Record<string, boolean>;
  responses: Record<string, GigResponse>;
  comments: Record<string, string[]>;
  reactions: Record<string, string>;
  settings: Settings;
  signedIn: boolean;
  activeRole: AccountRole;
  granted: AccountRole[];
  people: Person[];
  sessionId: string | null;
  authError: string;
  passes: Pass[];
  escrows: EscrowHold[];
  audit: AuditEntry[];
  requests: RoleRequest[];
  reviews: Record<string, WrittenReview[]>;
  notes: Record<string, Note[]>;
  bookings: StallBooking[];
  ownStall: OwnStall | null;
  profileClaims: ProfileClaim[];
  toggleGoing: (slug: string) => void;
  toggleInterested: (slug: string) => void;
  toggleLike: (slug: string) => void;
  toggleFollow: (key: string) => void;
  toggleSaved: (slug: string) => void;
  holdTicket: (slug: string) => void;
  respond: (gigId: string, response: GigResponse) => void;
  acceptBid: (gigId: string) => void;
  releaseEscrow: (id: string) => void;
  releaseDue: () => void;
  addComment: (slug: string, text: string) => void;
  setReaction: (key: string, emoji: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  signIn: (phone: string, pin: string, name?: string) => void;
  signOut: () => void;
  switchRole: (role: AccountRole) => void;
  requestRole: (role: AccountRole, note: string) => void;
  decideRequest: (id: string, approve: boolean) => void;
  grantRole: (personId: string, role: AccountRole) => void;
  revokeRole: (personId: string, role: AccountRole) => void;
  writeReview: (target: string, rating: number, text: string) => void;
  scanCode: (code: string) => "ok" | "used" | "missing" | "denied";
  bookStall: (stallSlug: string, stallName: string, eventSlug: string) => void;
  saveStall: (stall: Omit<OwnStall, "ownerId">) => void;
  applyProfile: (kind: ProfileKind, name: string, city: string, detail: string, bio: string) => void;
  decideProfile: (id: string, verify: boolean) => void;
  markNotesRead: () => void;
};

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function digits(phone: string) {
  return phone.replace(/\D/g, "");
}

function code() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

export function sessionPerson(s: Pick<AzState, "people" | "sessionId" | "signedIn">): Person | null {
  if (s.signedIn === false && !s.sessionId) return null;
  const people = s.people?.length ? s.people : SEED_PEOPLE;
  const id = s.sessionId || "thandi";
  return people.find((person) => person.id === id) ?? null;
}

function peopleOf(s: AzState) {
  return s.people?.length ? s.people : SEED_PEOPLE;
}

function withPeople(s: AzState, person: Person, people = peopleOf(s)) {
  const next = people.some((item) => item.id === person.id)
    ? people.map((item) => (item.id === person.id ? person : item))
    : [...people, person];
  const active = s.sessionId === person.id || (!s.sessionId && person.id === "thandi");
  return {
    people: next,
    ...(active ? { activeRole: person.activeRole, granted: person.roles, signedIn: true, sessionId: person.id } : {}),
  };
}

function entry(actor: string, action: string, detail: string): AuditEntry {
  return { id: uid(), at: Date.now(), actor, action, detail };
}

function note(text: string): Note {
  return { id: uid(), text, at: Date.now(), read: false };
}

function pushNote(notes: Record<string, Note[]>, personId: string, text: string) {
  return { ...notes, [personId]: [...(notes[personId] ?? []), note(text)] };
}

function escrowFor(s: AzState, gigId: string, person: Person, rate: number): EscrowHold {
  const split = crewSplit(rate, s.settings.crewMarginPercent, s.settings.crewMarginPaidBy);
  const gig = gigBy(gigId);
  return {
    id: uid(),
    gigId,
    crewId: person.id,
    crewName: person.name,
    organiserCharge: split.organiser,
    crewPayout: split.crew,
    margin: split.margin,
    status: "held",
    createdAt: Date.now(),
    releaseAt: Date.now() + s.settings.escrowReleaseHours * 60 * 60 * 1000,
  };
}

export const useAz = create<AzState>()(
  persist(
    (set, get) => ({
      going: {},
      interested: {},
      likes: {},
      follows: {},
      saved: {},
      tickets: {},
      responses: {},
      comments: {},
      reactions: {},
      settings: defaults,
      signedIn: true,
      activeRole: "buyer",
      granted: SEED_PEOPLE[0].roles,
      people: SEED_PEOPLE,
      sessionId: "thandi",
      authError: "",
      passes: [],
      escrows: [],
      audit: [],
      requests: [],
      reviews: {},
      notes: {},
      bookings: [],
      ownStall: null,
      profileClaims: [],
      toggleGoing: (slug) =>
        set((s) => ({
          going: { ...s.going, [slug]: !s.going[slug] },
          interested: { ...s.interested, [slug]: false },
        })),
      toggleInterested: (slug) =>
        set((s) => ({
          interested: { ...s.interested, [slug]: !s.interested[slug] },
          going: { ...s.going, [slug]: s.interested[slug] ? s.going[slug] : false },
        })),
      toggleLike: (slug) => set((s) => ({ likes: { ...s.likes, [slug]: !s.likes[slug] } })),
      toggleFollow: (key) => set((s) => ({ follows: { ...s.follows, [key]: !s.follows[key] } })),
      toggleSaved: (slug) => set((s) => ({ saved: { ...s.saved, [slug]: !s.saved[slug] } })),
      holdTicket: (slug) =>
        set((s) => {
          const buyer = sessionPerson(s);
          const event = eventBy(slug);
          if (!buyer || !event || (s.passes ?? []).some((item) => item.eventSlug === slug && item.buyerId === buyer.id)) return s;
          const money = ticketTotal(event.price, s.settings.ticketFeePercent);
          const pass: Pass = {
            id: uid(),
            code: code(),
            eventSlug: slug,
            buyerId: buyer.id,
            buyerName: buyer.name,
            paid: money.total,
            fee: money.fee,
            status: "valid",
            boughtAt: Date.now(),
          };
          return {
            tickets: { ...s.tickets, [slug]: true },
            going: { ...s.going, [slug]: true },
            passes: [...(s.passes ?? []), pass],
            notes: pushNote(s.notes ?? {}, buyer.id, `Ticket for ${event.title}. Door code ${pass.code}.`),
            audit: [...(s.audit ?? []), entry(buyer.name, "ticket.buy", `${event.title} · ${pass.code} · R${money.total}`)],
          };
        }),
      respond: (gigId, response) =>
        set((s) => {
          const person = sessionPerson(s);
          const gig = gigBy(gigId);
          if (!person || !gig) return s;
          const saved = { ...response, personId: person.id, personName: person.name };
          if (response.kind !== "interest") {
            return {
              responses: { ...s.responses, [gigId]: saved },
              notes: pushNote(s.notes ?? {}, person.id, `Bid sent for ${gig.role}.`),
              audit: [...(s.audit ?? []), entry(person.name, "gig.bid", `${gigId} · R${response.amount ?? gig.rate}`)],
            };
          }
          const hold = escrowFor(s, gigId, person, gig.rate);
          const organisers = peopleOf(s).filter((item) => item.roles.includes("organizer"));
          let notes = pushNote(s.notes ?? {}, person.id, `Rate accepted. R${hold.crewPayout} is held until the shift.`);
          for (const organiser of organisers) {
            notes = pushNote(notes, organiser.id, `${person.name} accepted ${gig.role}. R${hold.organiserCharge} is in escrow.`);
          }
          return {
            responses: { ...s.responses, [gigId]: saved },
            escrows: [...(s.escrows ?? []), hold],
            notes,
            audit: [...(s.audit ?? []), entry(person.name, "escrow.hold", `${gigId} · crew R${hold.crewPayout}`)],
          };
        }),
      acceptBid: (gigId) =>
        set((s) => {
          const actor = sessionPerson(s);
          const bid = s.responses[gigId];
          const gig = gigBy(gigId);
          if (!actor || !bid || !gig || bid.kind !== "bid") return s;
          if (!actor.superAdmin && actor.activeRole !== "organizer") return s;
          if ((s.escrows ?? []).some((item) => item.gigId === gigId && item.status === "held")) return s;
          const crewPerson = peopleOf(s).find((item) => item.id === bid.personId) ?? actor;
          const hold = escrowFor(s, gigId, { ...crewPerson, name: bid.personName || crewPerson.name }, bid.amount ?? gig.rate);
          let notes = pushNote(s.notes ?? {}, hold.crewId, `Your bid was accepted. R${hold.crewPayout} is in escrow.`);
          notes = pushNote(notes, actor.id, `Bid accepted. R${hold.organiserCharge} held.`);
          return {
            escrows: [...(s.escrows ?? []), hold],
            notes,
            audit: [...(s.audit ?? []), entry(actor.name, "escrow.hold", `Accepted bid ${gigId}`)],
          };
        }),
      releaseEscrow: (id) =>
        set((s) => {
          const actor = sessionPerson(s);
          const hold = (s.escrows ?? []).find((item) => item.id === id);
          if (!actor || !hold || hold.status === "released") return s;
          if (!actor.superAdmin && actor.activeRole !== "organizer") return s;
          return {
            escrows: (s.escrows ?? []).map((item) => (item.id === id ? { ...item, status: "released" } : item)),
            notes: pushNote(s.notes ?? {}, hold.crewId, `Escrow released. R${hold.crewPayout} is yours.`),
            audit: [...(s.audit ?? []), entry(actor.name, "escrow.release", `${hold.gigId} · R${hold.crewPayout} to ${hold.crewName}`)],
          };
        }),
      releaseDue: () =>
        set((s) => {
          const now = Date.now();
          let notes = s.notes ?? {};
          let changed = false;
          const escrows = (s.escrows ?? []).map((item) => {
            if (item.status === "held" && item.releaseAt <= now) {
              changed = true;
              notes = pushNote(notes, item.crewId, `Escrow released on schedule. R${item.crewPayout}.`);
              return { ...item, status: "released" as const };
            }
            return item;
          });
          if (!changed) return s;
          return {
            escrows,
            notes,
            audit: [...(s.audit ?? []), entry("Azantix", "escrow.release", "Scheduled release")],
          };
        }),
      addComment: (slug, text) =>
        set((s) => ({ comments: { ...s.comments, [slug]: [...(s.comments[slug] ?? []), text] } })),
      setReaction: (key, emoji) =>
        set((s) => {
          const reactions = s.reactions ?? {};
          return { reactions: { ...reactions, [key]: reactions[key] === emoji ? "" : emoji } };
        }),
      updateSettings: (patch) =>
        set((s) => {
          const actor = sessionPerson(s);
          if (!actor?.superAdmin) return s;
          const settings = { ...s.settings, ...patch };
          return {
            settings,
            audit: [...(s.audit ?? []), entry(actor.name, "settings.update", JSON.stringify(patch))],
          };
        }),
      signIn: (phone, pin, name) =>
        set((s) => {
          const key = digits(phone);
          const people = peopleOf(s).map((person) => ({ ...person, roles: [...person.roles] }));
          const found = people.find((person) => person.phone === key);
          if (found) {
            if (found.pin !== pin.trim()) return { authError: "Wrong pin for that number." };
            return {
              people,
              sessionId: found.id,
              signedIn: true,
              activeRole: found.activeRole,
              granted: found.roles,
              authError: "",
              audit: [...(s.audit ?? []), entry(found.name, "auth.sign-in", found.phone)],
            };
          }
          const display = (name ?? "").trim();
          if (!display) return { authError: "New number. Add your name to open the account." };
          if (pin.trim().length < 4) return { authError: "Use a pin of at least 4 digits." };
          const person: Person = {
            id: uid(),
            name: display,
            phone: key,
            pin: pin.trim(),
            roles: ["buyer"],
            activeRole: "buyer",
            superAdmin: false,
          };
          return {
            people: [...people, person],
            sessionId: person.id,
            signedIn: true,
            activeRole: "buyer",
            granted: person.roles,
            authError: "",
            audit: [...(s.audit ?? []), entry(person.name, "auth.sign-up", person.phone)],
          };
        }),
      signOut: () =>
        set((s) => {
          const actor = sessionPerson(s);
          return {
            signedIn: false,
            sessionId: null,
            audit: actor ? [...(s.audit ?? []), entry(actor.name, "auth.sign-out", actor.phone)] : s.audit,
          };
        }),
      switchRole: (role) =>
        set((s) => {
          const person = sessionPerson(s);
          if (!person || !person.roles.includes(role)) return s;
          const next = { ...person, activeRole: role };
          return {
            ...withPeople(s, next),
            audit: [...(s.audit ?? []), entry(person.name, "role.switch", role)],
          };
        }),
      requestRole: (role, noteText) =>
        set((s) => {
          const person = sessionPerson(s);
          if (!person || role === "buyer" || person.roles.includes(role)) return s;
          if ((s.requests ?? []).some((item) => item.personId === person.id && item.role === role && item.status === "pending")) {
            return s;
          }
          const request: RoleRequest = {
            id: uid(),
            personId: person.id,
            personName: person.name,
            role,
            note: noteText.trim().slice(0, 300),
            status: "pending",
          };
          const admins = peopleOf(s).filter((item) => item.superAdmin);
          let notes = s.notes ?? {};
          for (const admin of admins) notes = pushNote(notes, admin.id, `${person.name} asked for ${role}.`);
          return {
            requests: [...(s.requests ?? []), request],
            notes,
            audit: [...(s.audit ?? []), entry(person.name, "role.request", role)],
          };
        }),
      decideRequest: (id, approve) =>
        set((s) => {
          const actor = sessionPerson(s);
          const request = (s.requests ?? []).find((item) => item.id === id);
          if (!actor?.superAdmin || !request || request.status !== "pending") return s;
          const people = peopleOf(s);
          const target = people.find((item) => item.id === request.personId);
          let nextPeople = people;
          if (approve && target && !target.roles.includes(request.role)) {
            nextPeople = people.map((item) =>
              item.id === target.id ? { ...item, roles: [...item.roles, request.role] } : item,
            );
          }
          const granted = nextPeople.find((item) => item.id === request.personId);
          return {
            people: nextPeople,
            ...(s.sessionId === request.personId && granted ? { granted: granted.roles } : {}),
            requests: (s.requests ?? []).map((item) =>
              item.id === id ? { ...item, status: approve ? "approved" : "declined" } : item,
            ),
            notes: pushNote(
              s.notes ?? {},
              request.personId,
              approve ? `${ROLE_LABEL[request.role]} was granted.` : `${ROLE_LABEL[request.role]} was declined.`,
            ),
            audit: [...(s.audit ?? []), entry(actor.name, approve ? "role.grant" : "role.decline", `${request.personName} · ${request.role}`)],
          };
        }),
      grantRole: (personId, role) =>
        set((s) => {
          const actor = sessionPerson(s);
          const target = peopleOf(s).find((item) => item.id === personId);
          if (!actor?.superAdmin || !target || target.roles.includes(role)) return s;
          const next = { ...target, roles: [...target.roles, role] };
          return {
            ...withPeople(s, next),
            notes: pushNote(s.notes ?? {}, target.id, `${ROLE_LABEL[role]} was granted.`),
            audit: [...(s.audit ?? []), entry(actor.name, "role.grant", `${target.name} · ${role}`)],
          };
        }),
      revokeRole: (personId, role) =>
        set((s) => {
          const actor = sessionPerson(s);
          const target = peopleOf(s).find((item) => item.id === personId);
          if (!actor?.superAdmin || !target || role === "buyer") return s;
          if (target.superAdmin && role === "organizer") {
            /* superadmin can still drop organiser */
          }
          const roles = target.roles.filter((item) => item !== role);
          const next = { ...target, roles, activeRole: target.activeRole === role ? "buyer" : target.activeRole };
          return {
            ...withPeople(s, next),
            notes: pushNote(s.notes ?? {}, target.id, `${ROLE_LABEL[role]} was removed.`),
            audit: [...(s.audit ?? []), entry(actor.name, "role.revoke", `${target.name} · ${role}`)],
          };
        }),
      writeReview: (target, rating, text) =>
        set((s) => {
          const actor = sessionPerson(s);
          const body = text.trim();
          if (!actor || !body) return s;
          const review: WrittenReview = { id: uid(), author: actor.name, rating, text: body.slice(0, 400) };
          return {
            reviews: { ...(s.reviews ?? {}), [target]: [...(s.reviews?.[target] ?? []), review] },
            audit: [...(s.audit ?? []), entry(actor.name, "review.write", target)],
          };
        }),
      scanCode: (raw) => {
        const actor = sessionPerson(get());
        if (!actor || (!actor.superAdmin && !actor.roles.includes("scanner") && actor.activeRole !== "scanner")) return "denied";
        const wanted = raw.trim().toUpperCase();
        const pass = (get().passes ?? []).find((item) => item.code === wanted);
        if (!pass) return "missing";
        if (pass.status === "used") return "used";
        set((s) => ({
          passes: (s.passes ?? []).map((item) => (item.id === pass.id ? { ...item, status: "used" } : item)),
          notes: pushNote(s.notes ?? {}, pass.buyerId, `Door scanned ${pass.code}.`),
          audit: [...(s.audit ?? []), entry(actor.name, "ticket.scan", `${pass.code} · ${pass.buyerName}`)],
        }));
        return "ok";
      },
      bookStall: (stallSlug, stallName, eventSlug) =>
        set((s) => {
          const actor = sessionPerson(s);
          const event = eventBy(eventSlug);
          if (!actor || !event) return s;
          if (!actor.superAdmin && actor.activeRole !== "organizer") return s;
          const booking: StallBooking = {
            id: uid(),
            stallSlug,
            stallName,
            eventSlug,
            byName: actor.name,
            at: Date.now(),
          };
          return {
            bookings: [...(s.bookings ?? []), booking],
            notes: pushNote(s.notes ?? {}, actor.id, `${stallName} requested for ${event.title}.`),
            audit: [...(s.audit ?? []), entry(actor.name, "vendor.book", `${stallName} · ${event.title}`)],
          };
        }),
      saveStall: (stall) =>
        set((s) => {
          const actor = sessionPerson(s);
          if (!actor || (!actor.roles.includes("vendor") && !actor.superAdmin)) return s;
          return {
            ownStall: { ...stall, ownerId: actor.id },
            audit: [...(s.audit ?? []), entry(actor.name, "vendor.list", stall.name)],
          };
        }),
      applyProfile: (kind, name, city, detail, bio) =>
        set((s) => {
          const actor = sessionPerson(s);
          const stage = name.trim();
          const about = bio.trim();
          if (!actor || !stage || !about) return s;
          const claims = s.profileClaims ?? [];
          if (claims.some((item) => item.personId === actor.id && item.kind === kind && item.status !== "declined")) return s;
          let slug = stage
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
            .slice(0, 48) || kind;
          const taken = (value: string) =>
            claims.some((item) => item.kind === kind && item.slug === value) ||
            (kind === "artist" && !!artistBy(value)) ||
            (kind === "venue" && !!venueBy(value));
          let n = 2;
          const base = slug;
          while (taken(slug)) {
            slug = `${base}-${n}`;
            n += 1;
          }
          const claim: ProfileClaim = {
            id: uid(),
            kind,
            personId: actor.id,
            personName: actor.name,
            slug,
            name: stage,
            city: city.trim() || "Johannesburg",
            detail: detail.trim().slice(0, 160),
            bio: about.slice(0, 400),
            status: "pending",
          };
          let notes = s.notes ?? {};
          for (const admin of peopleOf(s).filter((item) => item.superAdmin)) {
            notes = pushNote(notes, admin.id, `${actor.name} asked to verify ${PROFILE_LABEL[kind]} ${stage}.`);
          }
          return {
            profileClaims: [...claims, claim],
            notes,
            audit: [...(s.audit ?? []), entry(actor.name, "profile.apply", `${kind} · ${stage}`)],
          };
        }),
      decideProfile: (id, verify) =>
        set((s) => {
          const actor = sessionPerson(s);
          const claim = (s.profileClaims ?? []).find((item) => item.id === id);
          if (!actor?.superAdmin || !claim || claim.status !== "pending") return s;
          return {
            profileClaims: (s.profileClaims ?? []).map((item) =>
              item.id === id ? { ...item, status: verify ? "verified" : "declined" } : item,
            ),
            notes: pushNote(
              s.notes ?? {},
              claim.personId,
              verify ? `${claim.name} is verified.` : `${claim.name} was not verified.`,
            ),
            audit: [
              ...(s.audit ?? []),
              entry(actor.name, verify ? "profile.verify" : "profile.decline", `${claim.kind} · ${claim.name}`),
            ],
          };
        }),
      markNotesRead: () =>
        set((s) => {
          const actor = sessionPerson(s);
          if (!actor) return s;
          const mine = s.notes?.[actor.id] ?? [];
          return { notes: { ...(s.notes ?? {}), [actor.id]: mine.map((item) => ({ ...item, read: true })) } };
        }),
    }),
    { name: "azantix", skipHydration: true },
  ),
);

let hydrationStarted = false;

export function hydrateAz() {
  if (hydrationStarted || typeof window === "undefined" || !useAz.persist?.rehydrate) return;
  hydrationStarted = true;
  void useAz.persist.rehydrate().then(() => {
    useAz.getState().releaseDue();
  });
}

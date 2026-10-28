package za.vula.api.attendance;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.common.QrKeys;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.Attendance;
import za.vula.api.domain.Event;
import za.vula.api.domain.StudentCard;
import za.vula.api.domain.StudentProfile;
import za.vula.api.domain.Ticket;
import za.vula.api.domain.User;
import za.vula.api.repo.AttendanceRepo;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.StudentCardRepo;
import za.vula.api.repo.StudentProfileRepo;
import za.vula.api.repo.TicketRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;

@Service
public class AttendanceService {
	private static final List<String> HELD = List.of("valid", "used");

	private final AttendanceRepo attendance;
	private final StudentProfileRepo profiles;
	private final StudentCardRepo cards;
	private final TicketRepo tickets;
	private final EventRepo events;
	private final UserRepo users;
	private final VulaProperties props;
	private final SeriesService series;
	private final za.vula.api.repo.TicketTypeRepo types;

	public AttendanceService(AttendanceRepo attendance, StudentProfileRepo profiles, StudentCardRepo cards, TicketRepo tickets,
			EventRepo events, UserRepo users, VulaProperties props, SeriesService series, za.vula.api.repo.TicketTypeRepo types) {
		this.series = series;
		this.types = types;
		this.attendance = attendance;
		this.profiles = profiles;
		this.cards = cards;
		this.tickets = tickets;
		this.events = events;
		this.users = users;
		this.props = props;
	}

	// ---------- Student profile (save once) ----------

	public Map<String, Object> profile(User user) {
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("institutions", AttendanceRules.INSTITUTIONS);
		out.put("phoneVerified", user.getPhone() != null);
		StudentProfile p = profiles.findById(user.getId()).orElse(null);
		out.put("saved", p != null);
		if (p != null) {
			out.put("studentNumber", p.getStudentNumber());
			out.put("institution", p.getInstitution());
			out.put("uniEmail", p.getUniEmail());
			out.put("emailVerified", emailVerified(user, p));
		}
		return out;
	}

	@Transactional
	public Map<String, Object> saveProfile(User user, Map<String, Object> body) {
		if (!Boolean.parseBoolean(String.valueOf(body.get("consent")))) {
			throw ApiException.bad("Please tick the consent box so the organiser can see your student number on the register");
		}
		String number = AttendanceRules.normaliseStudentNumber(str(body.get("studentNumber")));
		if (number == null) throw ApiException.bad("Enter a valid student number (letters and digits only)");
		String inst = str(body.get("institution"));
		if (inst == null || !AttendanceRules.INSTITUTIONS.contains(inst)) throw ApiException.bad("Choose your university or college");
		String email = str(body.get("uniEmail"));
		email = email == null || email.isBlank() ? null : email.trim().toLowerCase();
		if (email != null && !email.matches("[^@\\s]+@[^@\\s]+\\.[a-z]{2,}")) throw ApiException.bad("That email address doesn't look right");
		profiles.findByInstitutionAndStudentNumber(inst, number).ifPresent(other -> {
			if (!other.getUserId().equals(user.getId())) {
				throw ApiException.bad("That student number is already linked to another Azantix account. Contact support if it's yours.");
			}
		});
		StudentProfile p = profiles.findById(user.getId()).orElseGet(StudentProfile::new);
		boolean fresh = p.getUserId() == null;
		p.setUserId(user.getId());
		p.setStudentNumber(number);
		p.setInstitution(inst);
		p.setUniEmail(email);
		if (fresh || p.getConsentAt() == null) p.setConsentAt(OffsetDateTime.now());
		profiles.save(p);
		return profile(user);
	}

	@Transactional
	public Map<String, Object> deleteProfile(User user) {
		profiles.findById(user.getId()).ifPresent(profiles::delete);
		cards.deleteByUserId(user.getId());
		return Map.of("deleted", true);
	}

	/** Student cards and student numbers only exist on Students-only events. */
	static void requireStudentsOnly(Event event) {
		if (!event.isStudentGated()) throw ApiException.bad("Student cards are only used at Students-only events. Scan the ticket instead.");
	}

	private static boolean emailVerified(User user, StudentProfile p) {
		return p.getUniEmail() != null && user.isCampusVerified() && p.getUniEmail().equalsIgnoreCase(user.getCampusEmail());
	}

	// ---------- Mark the register ----------

	public record Mark(boolean marked, boolean alreadyIn, Attendance row, String message) {}

	/** Called by the Gate ticket scan (online and offline sync). Null unless the event is a register with an open session. */
	@Transactional
	public Mark fromTicketScan(Ticket t, Event event, UUID staffId, OffsetDateTime at, String clientId) {
		if (event == null || !event.isAttendanceRegister()) return null;
		Mark m = mark(event, t.getUserId(), t.getId(), "ticket", staffId, at, null, clientId);
		return m.row() == null ? null : m;
	}

	/**
	 * Insert-once. For a series the row is tied to the session running at {@code at}; the unique
	 * (event, user, session) index is the final dedupe for concurrent or replayed scans.
	 */
	Mark mark(Event event, UUID userId, UUID ticketId, String method, UUID staffId, OffsetDateTime at,
			AttendanceRules.Flag flag, String clientId) {
		OffsetDateTime when = at == null ? OffsetDateTime.now() : at;
		UUID sessionId = null;
		if (SeriesService.isSeries(event)) {
			var s = series.current(event, when);
			if (s == null) return new Mark(false, false, null, "No session is running right now");
			sessionId = s.getId();
		}
		Attendance existing = find(event.getId(), userId, sessionId);
		if (existing != null && AttendanceRules.SELF_METHODS.contains(existing.getMethod()) && !AttendanceRules.SELF_METHODS.contains(method)) {
			// Self-checked in earlier; now seen at the door. Record the gate admit once so later gate scans are duplicates.
			existing.setMethod(method);
			existing.setStaffId(staffId);
			attendance.save(existing);
			return new Mark(true, false, existing, "You're on the register");
		}
		if (existing != null) return new Mark(false, true, existing, "Already on the register");
		Attendance a = new Attendance();
		a.setEventId(event.getId());
		a.setSessionId(sessionId);
		a.setUserId(userId);
		a.setTicketId(ticketId);
		a.setMethod(method);
		a.setStaffId(staffId);
		a.setCheckedInAt(when);
		a.setClientId(clientId);
		if (flag != null) {
			a.setDistanceM(flag.distanceM());
			a.setFlagged(flag.flagged());
			a.setFlagReason(flag.reason());
		}
		try {
			attendance.saveAndFlush(a);
		} catch (DataIntegrityViolationException race) {
			Attendance won = find(event.getId(), userId, sessionId);
			if (won == null) throw race;
			return new Mark(false, true, won, "Already on the register");
		}
		return new Mark(true, false, a, "You're on the register");
	}

	private Attendance find(UUID eventId, UUID userId, UUID sessionId) {
		return (sessionId == null ? attendance.findByEventIdAndUserIdAndSessionIdIsNull(eventId, userId)
				: attendance.findByEventIdAndUserIdAndSessionId(eventId, userId, sessionId)).orElse(null);
	}

	private static Mark noSession(Mark m) {
		if (m.row() == null) throw ApiException.bad("No session of this series is running right now. Check the times on the event page.");
		return m;
	}

	private Event register(UUID eventId) {
		Event e = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		if (!e.isAttendanceRegister()) throw ApiException.bad("This event doesn't keep a register");
		return e;
	}

	/** Server rule for screen QR / NFC check-in. Paid events default to off. */
	public boolean selfCheckInAllowed(Event e) {
		boolean paid = AttendanceRules.paid(types.findByEventIdOrderBySortOrderAsc(e.getId()).stream().map(za.vula.api.domain.TicketType::getPrice).toList());
		return AttendanceRules.selfCheckInAllowed(e.getSelfCheckin(), paid);
	}

	private String eventKey(UUID eventId) {
		return QrKeys.eventKey(props.qr().hmacSecret(), eventId);
	}

	private Ticket heldTicket(UUID eventId, UUID userId) {
		return tickets.findByEventIdAndUserId(eventId, userId).stream()
				.filter(t -> HELD.contains(t.getStatus())).findFirst().orElse(null);
	}

	private void admitTicket(Ticket t, String gate, OffsetDateTime at) {
		if (t.getScanCount() == 0) {
			t.setScanCount(1);
			t.setStatus("used");
			t.setLastScannedAt(at);
			t.setLastScannedGate(gate);
			tickets.save(t);
		}
	}

	/** Organiser screen: the current rotating code plus the static NFC link. Owner checks happen in the controller. */
	public Map<String, Object> venueDisplay(Event event, String webBase) {
		if (!event.isAttendanceRegister()) throw ApiException.bad("Turn on the attendance register for this event first");
		if (!selfCheckInAllowed(event)) throw ApiException.bad("Self check-in is off for this event. Turn it on in the event settings, or mark people present at the door.");
		Instant now = Instant.now();
		long step = AttendanceRules.venueStep(now);
		String key = eventKey(event.getId());
		String code = AttendanceRules.venueCode(key, event.getId(), step);
		String base = webBase == null ? "https://azantix.co.za" : webBase.replaceAll("/+$", "");
		long next = (step + 1) * AttendanceRules.VENUE_STEP_SECONDS;
		return Map.of("code", code,
				"url", base + "/checkin/" + event.getId() + "?c=" + code,
				"nfcUrl", base + "/checkin/" + event.getId() + "?t=" + AttendanceRules.nfcToken(key, event.getId()),
				"rotateSeconds", AttendanceRules.VENUE_STEP_SECONDS,
				"expiresAt", Instant.ofEpochSecond(next).toString(),
				"serverTime", now.toString());
	}

	/** Student self check-in from the venue QR or NFC sticker. Location flags, never rejects. */
	@Transactional
	public Map<String, Object> selfCheckIn(User user, UUID eventId, Map<String, Object> body) {
		Event event = register(eventId);
		if (!selfCheckInAllowed(event)) throw ApiException.forbidden("Self check-in is off for this event. Show your ticket at the door.");
		String key = eventKey(eventId);
		String code = str(body.get("code"));
		String tag = str(body.get("tag"));
		String method;
		if (code != null) {
			if (!AttendanceRules.venueValid(key, eventId, AttendanceRules.parseVenue(code), Instant.now())) {
				throw ApiException.bad("That code has expired. Scan the screen again.");
			}
			method = "venue_qr";
		} else if (tag != null && AttendanceRules.nfcValid(key, eventId, tag)) {
			method = "nfc_tag";
		} else {
			throw ApiException.bad("Scan the code on the screen or tap the sticker at the venue");
		}
		Ticket t = heldTicket(eventId, user.getId());
		if (t == null) throw ApiException.forbidden("Get a ticket for this event first, then scan again");
		AttendanceRules.Flag flag = AttendanceRules.locationFlag(
				event.getLat() == null ? null : event.getLat().doubleValue(),
				event.getLng() == null ? null : event.getLng().doubleValue(),
				event.getAttendanceRadiusM(), dbl(body.get("lat")), dbl(body.get("lng")), dbl(body.get("accuracy")));
		Mark m = noSession(mark(event, user.getId(), t.getId(), method, null, OffsetDateTime.now(), flag, str(body.get("clientId"))));
		if (m.marked()) {
			Attendance a = m.row();
			// Raw coordinates are kept only to review a flag, and are wiped after 30 days.
			if (dbl(body.get("lat")) != null && dbl(body.get("lng")) != null) {
				a.setLat(BigDecimal.valueOf(dbl(body.get("lat"))).setScale(6, java.math.RoundingMode.HALF_UP));
				a.setLng(BigDecimal.valueOf(dbl(body.get("lng"))).setScale(6, java.math.RoundingMode.HALF_UP));
				attendance.save(a);
			}
			// Register only: the ticket stays valid, so it can still be scanned at the door, refunded or transferred.
		}
		return markView(m, event);
	}

	// ---------- Crew: student card and manual tick ----------

	/** Card scan at the gate. Linked card marks the register; unknown card asks crew to look up the student number once. */
	@Transactional
	public Map<String, Object> cardScan(AuthUser staff, String card, String kind, OffsetDateTime at, String clientId) {
		AccessPolicy.requireGateSession(staff);
		Event event = register(staff.eventId());
		requireStudentsOnly(event);
		String hash;
		try {
			hash = AttendanceRules.cardHash(card);
		} catch (IllegalArgumentException e) {
			return Map.of("marked", false, "needsLink", false, "message", "Card not readable. Try again or type the student number.", "severity", "red");
		}
		StudentCard linked = cards.findByCardHash(hash).orElse(null);
		if (linked == null) {
			return Map.of("marked", false, "needsLink", true, "severity", "yellow",
					"message", "New card. Type the student number once to link it.");
		}
		return tickFor(staff, event, linked.getUserId(), "card", at, clientId);
	}

	/** One-time link: crew type the student number while the card is in hand. */
	@Transactional
	public Map<String, Object> linkCard(AuthUser staff, String card, String kind, String studentNumber) {
		AccessPolicy.requireGateSession(staff);
		Event event = register(staff.eventId());
		requireStudentsOnly(event);
		StudentProfile p = findStudent(studentNumber, event);
		if (p == null) return Map.of("linked", false, "message", "No student with that number has claimed a ticket");
		String hash = AttendanceRules.cardHash(card);
		StudentCard c = cards.findByCardHash(hash).orElse(null);
		if (c != null && !c.getUserId().equals(p.getUserId())) {
			return Map.of("linked", false, "message", "This card is linked to someone else");
		}
		if (c == null) {
			c = new StudentCard();
			c.setUserId(p.getUserId());
			c.setCardHash(hash);
			c.setKind("nfc".equalsIgnoreCase(kind) ? "nfc" : "barcode");
			cards.save(c);
		}
		Map<String, Object> out = new HashMap<>(tickFor(staff, event, p.getUserId(), "card", null, null));
		out.put("linked", true);
		return out;
	}

	/** Manual tick by student number or booking reference (no phone, flat battery, broken card). */
	@Transactional
	public Map<String, Object> manual(AuthUser staff, String studentNumber, UUID ticketId, OffsetDateTime at, String clientId) {
		AccessPolicy.requireGateSession(staff);
		Event event = register(staff.eventId());
		UUID userId = null;
		if (ticketId != null) {
			Ticket t = tickets.findById(ticketId).orElse(null);
			if (t != null && t.getEventId().equals(event.getId())) userId = t.getUserId();
		} else if (event.isStudentGated()) {
			StudentProfile p = findStudent(studentNumber, event);
			if (p != null) userId = p.getUserId();
		} else {
			// Everyone events: crew look people up by the phone on their Azantix account, never a student number.
			for (String ph : AttendanceRules.phoneForms(studentNumber)) {
				var u = users.findByPhone(ph).orElse(null);
				if (u != null) { userId = u.getId(); break; }
			}
		}
		if (userId == null) return Map.of("marked", false, "message", "No ticket for this event", "severity", "red");
		return tickFor(staff, event, userId, "manual", at, clientId);
	}

	/** Gate offline queue: card and manual ticks recorded while offline. Ticket scans use the existing /scan/sync. */
	@Transactional
	public Map<String, Object> sync(AuthUser staff, List<Map<String, Object>> items) {
		AccessPolicy.requireGateSession(staff);
		int marked = 0, already = 0;
		List<Map<String, Object>> failed = new ArrayList<>();
		for (Map<String, Object> it : items == null ? List.<Map<String, Object>>of() : items) {
			String clientId = str(it.get("clientId"));
			OffsetDateTime at = parseAt(it.get("at"));
			Map<String, Object> r;
			try {
				if ("card".equals(it.get("kind"))) {
					r = cardScan(staff, str(it.get("card")), str(it.get("cardKind")), at, clientId);
				} else {
					UUID tid = it.get("ticketId") == null ? null : UUID.fromString(it.get("ticketId").toString());
					r = manual(staff, str(it.get("studentNumber")), tid, at, clientId);
				}
			} catch (RuntimeException e) {
				r = Map.of("marked", false, "message", e.getMessage() == null ? "Failed" : e.getMessage());
			}
			if (Boolean.TRUE.equals(r.get("marked"))) marked++;
			else if (Boolean.TRUE.equals(r.get("alreadyIn"))) already++;
			else failed.add(Map.of("clientId", clientId == null ? "" : clientId, "message", String.valueOf(r.get("message"))));
		}
		return Map.of("marked", marked, "alreadyIn", already, "failed", failed);
	}

	private Map<String, Object> tickFor(AuthUser staff, Event event, UUID userId, String method, OffsetDateTime at, String clientId) {
		Ticket t = heldTicket(event.getId(), userId);
		if (t == null) return Map.of("marked", false, "message", "No ticket for this event", "severity", "red");
		Mark m = mark(event, userId, t.getId(), method, staff.staffId(), at, null, clientId);
		if (m.row() == null) return Map.of("marked", false, "message", m.message(), "severity", "red");
		if (m.marked()) admitTicket(t, staff.gate(), m.row().getCheckedInAt());
		Map<String, Object> out = new HashMap<>(markView(m, event));
		users.findById(userId).ifPresent(u -> out.put("firstName", u.getFirstName() == null ? "Student" : u.getFirstName()));
		out.put("severity", m.marked() ? "green" : "yellow");
		return out;
	}

	private StudentProfile findStudent(String raw, Event event) {
		String n = AttendanceRules.normaliseStudentNumber(raw);
		if (n == null) return null;
		List<StudentProfile> matches = profiles.findByStudentNumber(n);
		if (matches.isEmpty()) return null;
		// Several institutions can share a number; keep the one holding a ticket for this event.
		for (StudentProfile p : matches) {
			if (tickets.existsByEventIdAndUserIdAndStatusIn(event.getId(), p.getUserId(), HELD)) return p;
		}
		return null;
	}

	private static Map<String, Object> markView(Mark m, Event event) {
		Map<String, Object> out = new HashMap<>();
		out.put("marked", m.marked());
		out.put("alreadyIn", m.alreadyIn());
		out.put("event", event.getTitle());
		out.put("method", m.row().getMethod());
		out.put("at", m.row().getCheckedInAt().toString());
		out.put("flagged", m.row().isFlagged());
		out.put("message", m.message());
		return out;
	}

	// ---------- Organiser list + CSV ----------

	/**
	 * Claimed vs present. Five queries total regardless of size: tickets, attendance, sessions, users, profiles (no N+1).
	 * For a series, rows are for one session (default: the running or most recent one) and every row carries the
	 * student's attendance % across sessions held so far.
	 */
	@Transactional(readOnly = true)
	public Map<String, Object> list(Event event, UUID sessionId) {
		List<Ticket> held = tickets.findByEventId(event.getId()).stream().filter(t -> HELD.contains(t.getStatus())).toList();
		List<Attendance> all = attendance.findByEventId(event.getId());
		boolean isSeries = SeriesService.isSeries(event);
		OffsetDateTime now = OffsetDateTime.now();
		List<za.vula.api.domain.EventSession> sess = isSeries ? series.repo().findByEventIdOrderByStartsAtAsc(event.getId()) : List.of();
		List<za.vula.api.domain.EventSession> heldSess = sess.stream()
				.filter(x -> "scheduled".equals(x.getStatus()) && !x.getStartsAt().isAfter(now.plus(SeriesRules.OPENS_BEFORE))).toList();
		UUID selected = null;
		if (isSeries) {
			if (sessionId != null && sess.stream().anyMatch(x -> x.getId().equals(sessionId))) selected = sessionId;
			else if (!heldSess.isEmpty()) selected = heldSess.get(heldSess.size() - 1).getId();
			else if (!sess.isEmpty()) selected = sess.get(0).getId();
		}
		Set<UUID> heldIds = heldSess.stream().map(za.vula.api.domain.EventSession::getId).collect(Collectors.toSet());
		final UUID sel = selected;
		Map<UUID, Attendance> byUser = new HashMap<>();
		Map<UUID, Integer> attendedCount = new HashMap<>();
		Map<UUID, Integer> presentPerSession = new HashMap<>();
		for (Attendance a : all) {
			if (java.util.Objects.equals(a.getSessionId(), sel)) byUser.putIfAbsent(a.getUserId(), a);
			if (a.getSessionId() != null) {
				presentPerSession.merge(a.getSessionId(), 1, Integer::sum);
				if (heldIds.contains(a.getSessionId())) attendedCount.merge(a.getUserId(), 1, Integer::sum);
			}
		}
		Set<UUID> userIds = held.stream().map(Ticket::getUserId).collect(Collectors.toSet());
		Map<UUID, User> userById = new HashMap<>();
		Map<UUID, StudentProfile> profById = new HashMap<>();
		if (!userIds.isEmpty()) {
			users.findAllById(userIds).forEach(u -> userById.put(u.getId(), u));
			if (event.isStudentGated()) profiles.findByUserIdIn(userIds).forEach(p -> profById.put(p.getUserId(), p));
		}
		boolean studentsOnly = event.isStudentGated();
		List<Map<String, Object>> rows = new ArrayList<>();
		Set<UUID> seen = new java.util.HashSet<>();
		int present = 0, flagged = 0;
		for (Ticket t : held) {
			if (!seen.add(t.getUserId())) continue; // one register line per student
			User u = userById.get(t.getUserId());
			StudentProfile p = profById.get(t.getUserId());
			Attendance a = byUser.get(t.getUserId());
			Map<String, Object> r = new LinkedHashMap<>();
			r.put("name", u == null ? "" : u.getFirstName() == null ? "" : (u.getFirstName() + (u.getLastName() == null ? "" : " " + u.getLastName())));
			if (studentsOnly) {
				r.put("studentNumber", p == null ? null : p.getStudentNumber());
				r.put("institution", p == null ? null : p.getInstitution());
			} else {
				r.put("phone", u == null ? null : u.getPhone());
			}
			r.put("bookingReference", t.getBookingReference());
			r.put("present", a != null);
			r.put("method", a == null ? null : a.getMethod());
			r.put("checkedInAt", a == null ? null : a.getCheckedInAt().toString());
			r.put("flagged", a != null && a.isFlagged());
			r.put("flagReason", a == null ? null : a.getFlagReason());
			r.put("distanceM", a == null ? null : a.getDistanceM());
			if (isSeries) {
				int n = attendedCount.getOrDefault(t.getUserId(), 0);
				r.put("sessionsAttended", n);
				r.put("sessionsHeld", heldSess.size());
				r.put("attendancePercent", SeriesRules.percent(n, heldSess.size()));
			}
			if (a != null) present++;
			if (a != null && a.isFlagged()) flagged++;
			rows.add(r);
		}
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("eventId", event.getId());
		out.put("title", event.getTitle());
		out.put("series", isSeries);
		out.put("studentsOnly", studentsOnly);
		out.put("claimed", rows.size());
		out.put("present", present);
		out.put("flagged", flagged);
		out.put("rows", rows);
		if (isSeries) {
			out.put("sessionId", sel);
			out.put("sessionsHeld", heldSess.size());
			out.put("sessions", sess.stream().map(x -> {
				Map<String, Object> m = SeriesService.sessionView(x);
				m.put("present", presentPerSession.getOrDefault(x.getId(), 0));
				m.put("held", heldIds.contains(x.getId()));
				return m;
			}).toList());
		}
		return out;
	}

	public Map<String, Object> list(Event event) {
		return list(event, null);
	}

	/** {@code summary=true} gives one line per student with their series %, otherwise the chosen session's register. */
	@SuppressWarnings("unchecked")
	public String csv(Event event, UUID sessionId, boolean summary) {
		Map<String, Object> l = list(event, sessionId);
		List<Map<String, Object>> rows = (List<Map<String, Object>>) l.get("rows");
		boolean students = Boolean.TRUE.equals(l.get("studentsOnly"));
		// Everyone events: no student columns, the account phone instead.
		String who = students ? "Name,Student number,Institution" : "Name,Phone";
		StringBuilder sb;
		if (summary && Boolean.TRUE.equals(l.get("series"))) {
			sb = new StringBuilder(who + ",Booking ref,Sessions attended,Sessions held,Attendance %\n");
			for (Map<String, Object> r : rows) {
				sb.append(String.join(",", whoCells(r, students), AttendanceRules.csv(r.get("bookingReference")),
						String.valueOf(r.get("sessionsAttended")), String.valueOf(r.get("sessionsHeld")),
						String.valueOf(r.get("attendancePercent")))).append('\n');
			}
			return sb.toString();
		}
		sb = new StringBuilder(who + ",Booking ref,Present,Method,Checked in (UTC),Flagged,Flag reason,Distance (m)\n");
		for (Map<String, Object> r : rows) {
			sb.append(String.join(",", whoCells(r, students), AttendanceRules.csv(r.get("bookingReference")),
					Boolean.TRUE.equals(r.get("present")) ? "Yes" : "No", AttendanceRules.csv(r.get("method")),
					AttendanceRules.csv(r.get("checkedInAt")), Boolean.TRUE.equals(r.get("flagged")) ? "Yes" : "No",
					AttendanceRules.csv(r.get("flagReason")), AttendanceRules.csv(r.get("distanceM")))).append('\n');
		}
		return sb.toString();
	}

	private static String whoCells(Map<String, Object> r, boolean students) {
		return students
				? String.join(",", AttendanceRules.csv(r.get("name")), AttendanceRules.csv(r.get("studentNumber")), AttendanceRules.csv(r.get("institution")))
				: String.join(",", AttendanceRules.csv(r.get("name")), AttendanceRules.csv(r.get("phone")));
	}

	public String csv(Event event) {
		return csv(event, null, false);
	}

	/** POPIA retention: clear raw coordinates older than 30 days, nightly. */
	@Scheduled(cron = "${VULA_ATTENDANCE_PURGE_CRON:0 15 3 * * *}", zone = "Africa/Johannesburg")
	@Transactional
	public int purgeCoordinates() {
		return attendance.clearCoordinatesBefore(OffsetDateTime.now().minusDays(AttendanceRules.COORD_RETENTION_DAYS));
	}

	private static String str(Object o) {
		return o == null ? null : o.toString().trim();
	}

	private static Double dbl(Object o) {
		if (o == null) return null;
		try {
			return Double.parseDouble(o.toString());
		} catch (NumberFormatException e) {
			return null;
		}
	}

	private static OffsetDateTime parseAt(Object o) {
		if (o == null) return null;
		try {
			OffsetDateTime t = OffsetDateTime.parse(o.toString());
			// Never accept a device time in the future.
			return t.isAfter(OffsetDateTime.now()) ? OffsetDateTime.now() : t;
		} catch (Exception e) {
			return null;
		}
	}
}

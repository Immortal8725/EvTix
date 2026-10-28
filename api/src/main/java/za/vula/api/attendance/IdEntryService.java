package za.vula.api.attendance;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.Event;
import za.vula.api.domain.Ticket;
import za.vula.api.domain.User;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.TicketRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;
import za.vula.api.service.NotifyService;

/**
 * Lost-phone entry. Holder side: save an SA ID / passport (hash + last 4 only, POPIA consent) and a personal backup
 * code (hash only, shown once). Gate side: crew check the physical ID, type the number, the holder says the code, and
 * the ticket is admitted exactly like a ticket scan with method {@code id_code}.
 */
@Service
public class IdEntryService {
	public static final String CONSENT = "I agree that Azantix keeps a one-way fingerprint of my ID or passport number (never the number itself) "
			+ "and its last 4 digits, only so gate crew can let me in if I lose my phone. I can remove it at any time.";
	static final List<String> HELD = List.of("valid", "used");

	private final UserRepo users;
	private final TicketRepo tickets;
	private final EventRepo events;
	private final AttendanceService attendance;
	private final NotifyService notify;
	private final NamedParameterJdbcTemplate db;
	private final VulaProperties props;
	final IdEntryRules.Lockout perId = new IdEntryRules.Lockout();
	final IdEntryRules.Lockout perDevice = new IdEntryRules.Lockout();

	public IdEntryService(UserRepo users, TicketRepo tickets, EventRepo events, AttendanceService attendance, NotifyService notify,
			NamedParameterJdbcTemplate db, VulaProperties props) {
		this.users = users;
		this.tickets = tickets;
		this.events = events;
		this.attendance = attendance;
		this.notify = notify;
		this.db = db;
		this.props = props;
	}

	private String secret() {
		return props.qr().hmacSecret();
	}

	// ---------- Holder ----------

	public Map<String, Object> status(User u) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("consentText", CONSENT);
		m.put("idSaved", u.getIdDocHash() != null);
		m.put("idKind", u.getIdDocKind());
		m.put("idLast4", u.getIdDocLast4());
		m.put("hasBackupCode", u.getBackupCodeHash() != null);
		m.put("backupCodeSetAt", u.getBackupCodeSetAt() == null ? null : u.getBackupCodeSetAt().toString());
		return m;
	}

	@Transactional
	public Map<String, Object> saveId(User u, Map<String, Object> body) {
		if (!Boolean.parseBoolean(String.valueOf(body.get("consent")))) throw ApiException.bad("Tick the consent box to save your ID");
		String kind = IdEntryRules.kind(String.valueOf(body.get("kind")));
		String n = IdEntryRules.normalise(kind, body.get("number") == null ? null : body.get("number").toString());
		if (n == null) {
			throw ApiException.bad(IdEntryRules.SA_ID.equals(kind) ? "That isn't a valid SA ID number. Check the 13 digits." : "Type the passport number as printed");
		}
		String hash = IdEntryRules.idHash(secret(), kind, n);
		users.findByIdDocHash(hash).filter(o -> !o.getId().equals(u.getId())).ifPresent(o -> {
			throw ApiException.conflict("That ID is already linked to another Azantix account. Contact support.");
		});
		u.setIdDocKind(kind);
		u.setIdDocHash(hash);
		u.setIdDocLast4(IdEntryRules.last4(n));
		u.setIdDocConsentAt(OffsetDateTime.now());
		Map<String, Object> out = new LinkedHashMap<>();
		if (u.getBackupCodeHash() == null) out.put("backupCode", issueCode(u)); // shown once
		users.save(u);
		out.putAll(status(u));
		return out;
	}

	@Transactional
	public Map<String, Object> removeId(User u) {
		u.setIdDocKind(null);
		u.setIdDocHash(null);
		u.setIdDocLast4(null);
		u.setIdDocConsentAt(null);
		u.setBackupCodeHash(null);
		u.setBackupCodeSetAt(null);
		users.save(u);
		return status(u);
	}

	/** New code replaces the old one. The plain code is returned once and never stored. */
	@Transactional
	public Map<String, Object> regenerate(User u) {
		String code = issueCode(u);
		users.save(u);
		Map<String, Object> out = new LinkedHashMap<>(status(u));
		out.put("backupCode", code);
		return out;
	}

	private String issueCode(User u) {
		String code = IdEntryRules.newCode();
		u.setBackupCodeHash(IdEntryRules.codeHash(secret(), u.getId(), code));
		u.setBackupCodeSetAt(OffsetDateTime.now());
		return code;
	}

	// ---------- Gate ----------

	@Transactional
	public Map<String, Object> admit(AuthUser staff, String rawKind, String rawNumber, String rawCode) {
		AccessPolicy.requireGateSession(staff);
		long now = System.currentTimeMillis();
		String device = "dev:" + staff.staffId() + ":" + staff.id();
		if (perDevice.locked(device, now)) throw ApiException.tooMany("Too many wrong codes on this device. Wait 15 minutes.");
		String kind = IdEntryRules.kind(rawKind);
		String n = IdEntryRules.normalise(kind, rawNumber);
		if (n == null) return reject(staff, null, null, "Not a valid " + (IdEntryRules.SA_ID.equals(kind) ? "SA ID number" : "passport number") + ". Check the card and type it again.");
		String hash = IdEntryRules.idHash(secret(), kind, n);
		String idKey = "id:" + hash;
		if (perId.locked(idKey, now)) {
			return reject(staff, null, null, "Locked after " + IdEntryRules.MAX_WRONG + " wrong codes. Try again in 15 minutes, or send them to the organiser.");
		}
		User u = users.findByIdDocHash(hash).orElse(null);
		if (u == null || u.getBackupCodeHash() == null) {
			return reject(staff, null, null, "No Azantix account has this ID saved. They need their phone or the organiser.");
		}
		String code = IdEntryRules.normaliseCode(rawCode);
		if (code.length() != IdEntryRules.CODE_LEN
				|| !za.vula.api.common.Util.timingSafeEq(IdEntryRules.codeHash(secret(), u.getId(), code), u.getBackupCodeHash())) {
			perId.miss(idKey, now);
			perDevice.miss(device, now);
			return reject(staff, null, u.getId(), "Wrong backup code. Do not let them in on this ID.");
		}
		perId.clear(idKey);
		Event event = events.findById(staff.eventId()).orElseThrow(() -> ApiException.notFound("Event not found"));
		Ticket t = tickets.findByEventIdAndUserId(event.getId(), u.getId()).stream()
				.filter(x -> HELD.contains(x.getStatus())).findFirst().orElse(null);
		if (t == null) return reject(staff, null, u.getId(), "Code is right, but they have no ticket for this event.");
		OffsetDateTime at = OffsetDateTime.now();
		String gate = staff.gate() == null || staff.gate().isBlank() ? "Main" : staff.gate();
		boolean duplicate;
		boolean series = SeriesService.isSeries(event);
		AttendanceService.Mark mark = event.isAttendanceRegister()
				? attendance.mark(event, u.getId(), t.getId(), "id_code", staff.staffId(), at, null, null) : null;
		if (series && mark != null) {
			if (mark.row() == null) return reject(staff, t.getId(), u.getId(), mark.message());
			duplicate = AttendanceRules.gateDuplicate(mark.marked(), mark.row().getMethod());
		} else {
			duplicate = t.getScanCount() > 0;
		}
		if (duplicate) {
			audit(staff, t.getId(), u.getId(), "id_code_duplicate", "ID + code: already in" + (series ? " this session" : ""));
			return Map.of("admitted", false, "duplicate", true, "severity", "red",
					"message", "Already in" + (series ? " for this session" : "") + ". This ticket was used at " + t.getLastScannedGate());
		}
		// Same as a ticket scan: the ticket is used, so the QR can't also get someone in.
		t.setScanCount(t.getScanCount() + 1);
		t.setStatus("used");
		t.setLastScannedAt(at);
		t.setLastScannedGate(gate);
		tickets.save(t);
		audit(staff, t.getId(), u.getId(), "id_code_checkin", "ID ending " + u.getIdDocLast4() + " + backup code at " + gate);
		String note = "Your Azantix ticket for " + event.getTitle() + " was used at " + gate
				+ " with your ID and backup code. If this wasn't you, contact the organiser and change your backup code.";
		notify.inApp(u, "id_entry_used", note);
		if (notify.ticketSmsLive() && u.getPhone() != null) notify.deliverTicketSms(u.getId(), u.getPhone(), note, "ID entry notice");
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("admitted", true);
		out.put("duplicate", false);
		out.put("severity", "green");
		out.put("firstName", u.getFirstName());
		out.put("idLast4", u.getIdDocLast4());
		out.put("message", "Welcome in. ID and backup code checked");
		return out;
	}

	private Map<String, Object> reject(AuthUser staff, UUID ticketId, UUID holder, String message) {
		audit(staff, ticketId, holder, "id_code_rejected", message);
		return Map.of("admitted", false, "duplicate", false, "severity", "red", "message", message);
	}

	/** phoneless_audit: crew member, time (default now()), gate in the note. Never the ID number or code. */
	void audit(AuthUser staff, UUID ticketId, UUID holder, String action, String note) {
		String gate = staff.gate() == null ? "Main" : staff.gate();
		db.update("INSERT INTO phoneless_audit (event_id, ticket_id, staff_id, actor_user_id, action, note) VALUES (:e, :t, :s, :a, :act, :n)",
				new MapSqlParameterSource("e", staff.eventId()).addValue("t", ticketId).addValue("s", staff.staffId())
						.addValue("a", staff.id()).addValue("act", action).addValue("n", "[" + gate + "] " + note));
	}
}

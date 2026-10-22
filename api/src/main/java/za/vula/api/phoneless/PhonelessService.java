package za.vula.api.phoneless;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.common.Util;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.Event;
import za.vula.api.domain.User;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;
import za.vula.api.service.CatalogService;
import za.vula.api.service.NotifyService;

/**
 * Phoneless access: SMS door codes, printable single-use tickets, named guests checked in by ID, box office codes.
 * Every gate action is server-verified, single-use and written to phoneless_audit.
 */
@Service
public class PhonelessService {
	static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("EEE d MMM HH:mm", Locale.forLanguageTag("en-ZA"));
	private final NamedParameterJdbcTemplate db;
	private final VulaProperties props;
	private final NotifyService notify;
	private final CatalogService catalog;
	final PhonelessRules.Limiter codeLimiter = new PhonelessRules.Limiter(10, 60_000);
	final PhonelessRules.Limiter searchLimiter = new PhonelessRules.Limiter(30, 60_000);
	final PhonelessRules.Limiter smsLimiter = new PhonelessRules.Limiter(3, 3_600_000);

	public PhonelessService(NamedParameterJdbcTemplate db, VulaProperties props, NotifyService notify, CatalogService catalog) {
		this.db = db;
		this.props = props;
		this.notify = notify;
		this.catalog = catalog;
	}

	private String secret() {
		return props.qr().hmacSecret();
	}

	// ---------- 1. SMS ticket ----------

	@Transactional
	public Map<String, Object> sendSms(User owner, UUID ticketId, String rawPhone) {
		Map<String, Object> t = ownedTicket(owner, ticketId);
		String phone = Util.normalizePhone(rawPhone == null || rawPhone.isBlank() ? owner.getPhone() : rawPhone);
		if (phone == null || phone.isBlank()) throw ApiException.bad("Add the phone number that should get the SMS");
		if (!smsLimiter.allow("sms:" + ticketId, System.currentTimeMillis())) {
			throw ApiException.tooMany("This ticket has had 3 SMSes in the last hour. Try again later");
		}
		String code = issueCode(t);
		String body = PhonelessRules.smsBody((String) t.get("title"), when(t.get("start_date_time")), code,
				(String) t.get("booking_reference"));
		String status = notify.deliverTicketSms(owner.getId(), phone, body, PhonelessRules.smsLogNotice(code));
		audit((UUID) t.get("event_id"), ticketId, null, owner.getId(), "sms_sent", "SMS " + status + " to " + PhonelessRules.maskPhone(phone));
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("status", status);
		out.put("sentTo", PhonelessRules.maskPhone(phone));
		out.put("codeHint", PhonelessRules.hint(code));
		out.put("message", "sent".equals(status) ? "Ticket SMS sent." : "SMS is not switched on yet, so we logged it instead.");
		if (props.demo()) out.put("demoCode", code); // test servers only, so the flow can be tried without Twilio
		return out;
	}

	/** New door code for a ticket. Replaces any older code and is tied to the current QR seed. */
	String issueCode(Map<String, Object> t) {
		String eventId = t.get("event_id").toString();
		for (int i = 0; i < 5; i++) {
			String code = PhonelessRules.newDoorCode();
			try {
				db.update("UPDATE tickets SET door_code_hash = :h, door_code_hint = :hint, door_code_used_at = NULL, "
						+ "phoneless_seed = qr_seed WHERE id = :id",
						new MapSqlParameterSource().addValue("h", PhonelessRules.codeHash(secret(), eventId, code))
								.addValue("hint", PhonelessRules.hint(code)).addValue("id", t.get("id")));
				return code;
			} catch (org.springframework.dao.DuplicateKeyException collision) {
				// try another code
			}
		}
		throw ApiException.conflict("Could not make a door code, try again");
	}

	@Transactional
	public Map<String, Object> redeemCode(AuthUser staff, String raw, String gate) {
		AccessPolicy.requireGateSession(staff);
		if (!codeLimiter.allow("code:" + staff.staffId() + ":" + staff.id(), System.currentTimeMillis())) {
			throw ApiException.tooMany("Too many codes typed. Wait a minute, then try again");
		}
		String code = PhonelessRules.normaliseCode(raw);
		if (!PhonelessRules.wellFormed(code)) {
			return reject(staff, null, "code_rejected", "That is not an Azantix door code. It has 8 letters and numbers");
		}
		String hash = PhonelessRules.codeHash(secret(), staff.eventId().toString(), code);
		List<Map<String, Object>> rows = db.queryForList(TICKET_SQL + " WHERE t.event_id = :e AND t.door_code_hash = :h FOR UPDATE OF t",
				new MapSqlParameterSource("e", staff.eventId()).addValue("h", hash));
		if (rows.isEmpty()) return reject(staff, null, "code_rejected", "Code not found for this event");
		Map<String, Object> t = rows.get(0);
		if (!String.valueOf(t.get("qr_seed")).equals(String.valueOf(t.get("phoneless_seed")))) {
			return reject(staff, (UUID) t.get("id"), "code_rejected", "This code was replaced after a transfer or resale");
		}
		if (t.get("door_code_used_at") != null || "used".equals(t.get("status"))) {
			return reject(staff, (UUID) t.get("id"), "code_rejected", "Already used. This code let someone in at " + when(t.get("last_scanned_at")));
		}
		if (!"valid".equals(t.get("status"))) {
			return reject(staff, (UUID) t.get("id"), "code_rejected", "Ticket not valid (" + t.get("status") + ")");
		}
		db.update("UPDATE tickets SET door_code_used_at = NOW()" + ADMIT + " WHERE id = :id",
				new MapSqlParameterSource("id", t.get("id")).addValue("g", gate(staff, gate)));
		audit(staff.eventId(), (UUID) t.get("id"), staff.staffId(), staff.id(), "code_checkin", "Typed door code");
		return admitted(t, "Welcome in. Code checked");
	}

	// ---------- 2. Printable ticket ----------

	@Transactional
	public byte[] pdfForOwner(User owner, UUID ticketId) {
		Map<String, Object> t = ownedTicket(owner, ticketId);
		audit((UUID) t.get("event_id"), ticketId, null, owner.getId(), "pdf_downloaded", "Owner printed ticket");
		return TicketPdf.render(List.of(page(t)));
	}

	@Transactional
	public byte[] pdfForEvent(User organiser, UUID eventId) {
		Event e = catalog.owned(organiser, eventId);
		List<Map<String, Object>> rows = db.queryForList(TICKET_SQL + " WHERE t.event_id = :e AND t.status = 'valid' ORDER BY t.created_at LIMIT 2000",
				new MapSqlParameterSource("e", e.getId()));
		if (rows.isEmpty()) throw ApiException.bad("There are no valid tickets to print yet");
		List<TicketPdf.Page> pages = new ArrayList<>();
		for (Map<String, Object> t : rows) pages.add(page(t));
		audit(e.getId(), null, null, organiser.getId(), "pdf_downloaded", "Organiser bulk print of " + rows.size() + " tickets");
		return TicketPdf.render(pages);
	}

	TicketPdf.Page page(Map<String, Object> t) {
		String nonce = (String) t.get("print_nonce");
		if (nonce == null || !String.valueOf(t.get("qr_seed")).equals(String.valueOf(t.get("phoneless_seed")))) {
			nonce = Util.randomHex(12);
			db.update("UPDATE tickets SET print_nonce = :n, print_used_at = NULL, phoneless_seed = qr_seed WHERE id = :id",
					new MapSqlParameterSource("n", nonce).addValue("id", t.get("id")));
		}
		String token = PhonelessRules.printToken(secret(), t.get("id").toString(), t.get("event_id").toString(), nonce);
		return new TicketPdf.Page((String) t.get("title"), when(t.get("start_date_time")), (String) t.get("venue_name"),
				(String) t.get("type_name"), displayName(t), (String) t.get("booking_reference"), (String) t.get("seat_label"), token);
	}

	/** Gate check for a printed QR (AZP1...). Locks on first scan. */
	@Transactional
	public Map<String, Object> validatePrint(AuthUser staff, String raw, String gate) {
		AccessPolicy.requireGateSession(staff);
		PhonelessRules.PrintToken tok = PhonelessRules.parsePrint(raw);
		UUID id;
		try {
			id = tok == null ? null : UUID.fromString(tok.ticketId());
		} catch (IllegalArgumentException ex) {
			id = null;
		}
		if (id == null) return reject(staff, null, "print_rejected", "Not an Azantix printed ticket");
		List<Map<String, Object>> rows = db.queryForList(TICKET_SQL + " WHERE t.id = :id FOR UPDATE OF t", new MapSqlParameterSource("id", id));
		if (rows.isEmpty()) return reject(staff, null, "print_rejected", "Unknown ticket");
		Map<String, Object> t = rows.get(0);
		if (!staff.eventId().equals(t.get("event_id"))) return reject(staff, id, "print_rejected", "Wrong event");
		if (!PhonelessRules.printValid(secret(), tok, t.get("event_id").toString(), (String) t.get("print_nonce"))
				|| !String.valueOf(t.get("qr_seed")).equals(String.valueOf(t.get("phoneless_seed")))) {
			return reject(staff, id, "print_rejected", "This printout was replaced or tampered with");
		}
		if (t.get("print_used_at") != null || "used".equals(t.get("status"))) {
			return reject(staff, id, "print_rejected", "Already used. This printout was scanned at " + when(t.get("last_scanned_at")));
		}
		if (!"valid".equals(t.get("status"))) return reject(staff, id, "print_rejected", "Ticket not valid (" + t.get("status") + ")");
		db.update("UPDATE tickets SET print_used_at = NOW()" + ADMIT + " WHERE id = :id",
				new MapSqlParameterSource("id", id).addValue("g", gate(staff, gate)));
		audit(staff.eventId(), id, staff.staffId(), staff.id(), "print_checkin", "Printed ticket scanned");
		return admitted(t, "Welcome in. Printed ticket now locked");
	}

	// ---------- 3. Buy for someone else ----------

	@Transactional
	public Map<String, Object> nameGuest(User owner, UUID ticketId, Map<String, Object> body) {
		Map<String, Object> t = ownedTicket(owner, ticketId);
		String name;
		PhonelessRules.GuestId gid;
		try {
			name = PhonelessRules.cleanName(str(body, "fullName"));
			gid = PhonelessRules.minimiseId(secret(), str(body, "idNumber"));
		} catch (IllegalArgumentException ex) {
			throw ApiException.bad(ex.getMessage());
		}
		String phone = str(body, "phone");
		phone = phone == null || phone.isBlank() ? null : Util.normalizePhone(phone);
		db.update("UPDATE tickets SET guest_name = :n, holder_name = :n, guest_id_last4 = :l4, guest_id_hash = :h, guest_id_full_hash = :fh, guest_id_salt = :salt, guest_phone = :p, "
				+ "updated_at = NOW() WHERE id = :id",
				new MapSqlParameterSource("n", name).addValue("l4", gid.last4()).addValue("h", gid.hash()).addValue("fh", gid.fullHash()).addValue("salt", gid.salt()).addValue("p", phone)
						.addValue("id", ticketId));
		audit((UUID) t.get("event_id"), ticketId, null, owner.getId(), "guest_named", "Ticket named for a guest"
				+ (gid.last4() == null ? "" : ", ID ending " + gid.last4()));
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("ticketId", ticketId);
		out.put("guestName", name);
		out.put("idLast4", gid.last4());
		out.put("message", "Done. " + PhonelessRules.maskName(name) + " can get in with an ID that matches this name.");
		if (phone != null) out.put("sms", sendSms(owner, ticketId, phone));
		return out;
	}

	public Map<String, Object> search(AuthUser staff, String q) {
		AccessPolicy.requireGateSession(staff);
		if (!searchLimiter.allow("search:" + staff.staffId() + ":" + staff.id(), System.currentTimeMillis())) {
			throw ApiException.tooMany("Too many searches. Wait a minute, then try again");
		}
		String kind = PhonelessRules.searchKind(q);
		MapSqlParameterSource p = new MapSqlParameterSource("e", staff.eventId());
		String where;
		switch (kind) {
			case "name" -> {
				where = "(LOWER(t.guest_name) LIKE :q OR LOWER(t.holder_name) LIKE :q OR LOWER(COALESCE(u.first_name,'') || ' ' || COALESCE(u.last_name,'')) LIKE :q)";
				p.addValue("q", "%" + q.trim().toLowerCase(Locale.ROOT).replace("%", "").replace("_", "") + "%");
			}
			case "id_last4" -> {
				where = "t.guest_id_hash = :h";
				p.addValue("h", PhonelessRules.minimiseId(secret(), q).hash());
			}
			case "phone" -> {
				where = "(u.phone = :ph OR t.guest_phone = :ph)";
				p.addValue("ph", Util.normalizePhone(q));
			}
			default -> throw ApiException.bad("Type at least 3 letters of the name, the last 4 ID digits, or the phone number");
		}
		List<Map<String, Object>> rows = db.queryForList(TICKET_SQL + " WHERE t.event_id = :e AND " + where
				+ " ORDER BY t.status DESC, t.created_at LIMIT 10", p);
		List<Map<String, Object>> out = new ArrayList<>();
		for (Map<String, Object> t : rows) {
			Map<String, Object> r = new LinkedHashMap<>();
			r.put("ticketId", t.get("id"));
			r.put("name", displayName(t));
			r.put("namedGuest", t.get("guest_name") != null);
			r.put("idLast4", t.get("guest_id_last4"));
			r.put("ticketType", t.get("type_name"));
			r.put("status", t.get("status"));
			r.put("bookingReference", t.get("booking_reference"));
			out.add(r);
		}
		audit(staff.eventId(), null, staff.staffId(), staff.id(), "guest_search", "Search by " + kind + ", " + out.size() + " found");
		return Map.of("results", out, "hint", "Check the guest's ID matches the name before you let them in.");
	}

	@Transactional
	public Map<String, Object> idCheckIn(AuthUser staff, UUID ticketId, boolean idSeen, String gate) {
		AccessPolicy.requireGateSession(staff);
		if (!idSeen) throw ApiException.bad("Confirm you checked the guest's ID first");
		List<Map<String, Object>> rows = db.queryForList(TICKET_SQL + " WHERE t.id = :id FOR UPDATE OF t", new MapSqlParameterSource("id", ticketId));
		if (rows.isEmpty() || !staff.eventId().equals(rows.get(0).get("event_id"))) {
			return reject(staff, null, "id_rejected", "Ticket not found for this event");
		}
		Map<String, Object> t = rows.get(0);
		if ("used".equals(t.get("status"))) return reject(staff, ticketId, "id_rejected", "Already checked in at " + when(t.get("last_scanned_at")));
		if (!"valid".equals(t.get("status"))) return reject(staff, ticketId, "id_rejected", "Ticket not valid (" + t.get("status") + ")");
		db.update("UPDATE tickets SET door_code_used_at = COALESCE(door_code_used_at, NOW())" + ADMIT + " WHERE id = :id",
				new MapSqlParameterSource("id", ticketId).addValue("g", gate(staff, gate)));
		audit(staff.eventId(), ticketId, staff.staffId(), staff.id(), "id_checkin", "Staff confirmed ID by eye");
		return admitted(t, "Welcome in. ID checked");
	}

	/**
	 * Gate: compare a scanned (smart ID PDF417 / ID book barcode) or typed ID with the named guest.
	 * Only a yes/no comes back; the number is not stored, logged or echoed.
	 */
	public Map<String, Object> idMatch(AuthUser staff, UUID ticketId, String scanned, boolean fromBarcode) {
		AccessPolicy.requireGateSession(staff);
		if (!codeLimiter.allow("idm:" + staff.staffId() + ":" + staff.id(), System.currentTimeMillis())) {
			throw ApiException.tooMany("Too many ID checks. Wait a minute, then try again");
		}
		String id = fromBarcode ? PhonelessRules.idFromBarcode(scanned) : (scanned == null ? null : scanned.replaceAll("\\D", ""));
		if (id == null || id.isEmpty() || (id.length() == 13 && !PhonelessRules.luhnOk(id))) {
			return Map.of("match", false, "readable", false, "message", "Could not read a valid SA ID number. Try again or type it");
		}
		List<Map<String, Object>> rows = db.queryForList(TICKET_SQL + " WHERE t.id = :id", new MapSqlParameterSource("id", ticketId));
		if (rows.isEmpty() || !staff.eventId().equals(rows.get(0).get("event_id"))) throw ApiException.notFound("Ticket not found for this event");
		Map<String, Object> t = rows.get(0);
		boolean match = PhonelessRules.idMatches(secret(), id, (String) t.get("guest_id_hash"), (String) t.get("guest_id_full_hash"),
				(String) t.get("guest_id_salt"));
		audit(staff.eventId(), ticketId, staff.staffId(), staff.id(), match ? "id_match" : "id_mismatch",
				(fromBarcode ? "ID barcode scanned" : "ID typed") + (match ? ", matched" : ", did not match"));
		return Map.of("match", match, "readable", true, "message", match
				? "ID matches the named guest. Check the photo, then let them in"
				: "ID does not match this ticket. Do not let them in on this ticket");
	}

	// ---------- 4. Box office ----------

	/** A wristband or slip code for each ticket sold at the door. Same single-use rules as an SMS code. */
	@Transactional
	public String slipCode(UUID ticketId) {
		List<Map<String, Object>> rows = db.queryForList(TICKET_SQL + " WHERE t.id = :id", new MapSqlParameterSource("id", ticketId));
		if (rows.isEmpty()) throw ApiException.notFound("Ticket not found");
		return issueCode(rows.get(0));
	}

	public Map<String, Object> reconciliation(User organiser, UUID eventId) {
		Event e = catalog.owned(organiser, eventId);
		List<Map<String, Object>> rows = db.queryForList("SELECT o.created_at, o.door_tender, o.total, o.status, "
				+ "COALESCE(NULLIF(TRIM(COALESCE(u.first_name,'') || ' ' || COALESCE(u.last_name,'')), ''), s.phone, 'Door staff') AS seller, "
				+ "(SELECT COALESCE(SUM(i.quantity),0) FROM order_items i WHERE i.order_id = o.id) AS qty "
				+ "FROM orders o LEFT JOIN staff s ON s.id = o.door_staff_id LEFT JOIN users u ON u.id = s.user_id "
				+ "WHERE o.event_id = :e AND o.channel = 'door' AND (o.status = 'door_cash' OR (o.door_tender = 'card' AND o.status = 'paid')) "
				+ "ORDER BY o.created_at", new MapSqlParameterSource("e", e.getId()));
		List<PhonelessRules.Sale> sales = new ArrayList<>();
		for (Map<String, Object> r : rows) {
			sales.add(new PhonelessRules.Sale(instant(r.get("created_at")), String.valueOf(r.get("seller")),
					String.valueOf(r.get("door_tender")), (BigDecimal) r.get("total"), ((Number) r.get("qty")).intValue()));
		}
		List<Map<String, Object>> days = PhonelessRules.reconcile(sales);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("eventId", e.getId());
		out.put("title", e.getTitle());
		out.put("rows", days);
		out.put("cashTotal", PhonelessRules.total(days, "cash"));
		out.put("cardTotal", PhonelessRules.total(days, "card"));
		out.put("note", "Cash stays with your team at the door, so it is shown here and on your payout statement but is not paid out by Azantix.");
		return out;
	}

	// ---------- shared ----------

	static final String TICKET_SQL = "SELECT t.id, t.event_id, t.user_id, t.status, t.qr_seed, t.booking_reference, t.seat_label, t.holder_name, "
			+ "t.guest_name, t.guest_id_last4, t.guest_id_hash, t.guest_id_full_hash, t.guest_id_salt, t.door_code_used_at, t.print_nonce, t.print_used_at, t.phoneless_seed, t.last_scanned_at, "
			+ "e.title, e.start_date_time, e.venue_name, tt.name AS type_name, u.first_name, u.last_name "
			+ "FROM tickets t JOIN events e ON e.id = t.event_id JOIN ticket_types tt ON tt.id = t.ticket_type_id "
			+ "LEFT JOIN users u ON u.id = t.user_id";
	static final String ADMIT = ", status = 'used', scan_count = scan_count + 1, last_scanned_at = NOW(), last_scanned_gate = :g, updated_at = NOW()";

	Map<String, Object> ownedTicket(User owner, UUID ticketId) {
		List<Map<String, Object>> rows = db.queryForList(TICKET_SQL + " WHERE t.id = :id", new MapSqlParameterSource("id", ticketId));
		if (rows.isEmpty() || !owner.getId().equals(rows.get(0).get("user_id"))) throw ApiException.notFound("Ticket not found");
		Map<String, Object> t = rows.get(0);
		if (!"valid".equals(t.get("status"))) throw ApiException.bad("Only valid tickets can be sent or printed");
		return t;
	}

	static String displayName(Map<String, Object> t) {
		if (t.get("guest_name") != null) return PhonelessRules.maskName((String) t.get("guest_name"));
		if (t.get("holder_name") != null) return PhonelessRules.maskName((String) t.get("holder_name"));
		String n = ((t.get("first_name") == null ? "" : t.get("first_name")) + " " + (t.get("last_name") == null ? "" : t.get("last_name"))).trim();
		return PhonelessRules.maskName(n);
	}

	private Map<String, Object> admitted(Map<String, Object> t, String message) {
		Map<String, Object> res = new HashMap<>();
		res.put("valid", true);
		res.put("duplicate", false);
		res.put("firstName", displayName(t));
		res.put("ticketType", t.get("type_name"));
		res.put("bookingReference", t.get("booking_reference"));
		res.put("idLast4", t.get("guest_id_last4"));
		res.put("message", message);
		res.put("severity", "green");
		return res;
	}

	private Map<String, Object> reject(AuthUser staff, UUID ticketId, String action, String message) {
		audit(staff.eventId(), ticketId, staff.staffId(), staff.id(), action, message);
		Map<String, Object> res = new HashMap<>();
		res.put("valid", false);
		res.put("duplicate", message.startsWith("Already"));
		res.put("message", message);
		res.put("severity", message.startsWith("Already") ? "yellow" : "red");
		return res;
	}

	void audit(UUID eventId, UUID ticketId, UUID staffId, UUID actor, String action, String note) {
		db.update("INSERT INTO phoneless_audit (event_id, ticket_id, staff_id, actor_user_id, action, note) VALUES (:e, :t, :s, :a, :act, :n)",
				new MapSqlParameterSource("e", eventId).addValue("t", ticketId).addValue("s", staffId).addValue("a", actor)
						.addValue("act", action).addValue("n", note));
	}

	private static String gate(AuthUser staff, String gate) {
		return gate == null || gate.isBlank() ? (staff.gate() == null ? "Main" : staff.gate()) : gate;
	}

	static String when(Object ts) {
		java.time.Instant i = instant(ts);
		return i == null ? "an earlier scan" : WHEN.format(i.atZone(PhonelessRules.SA));
	}

	static java.time.Instant instant(Object ts) {
		if (ts instanceof Timestamp s) return s.toInstant();
		if (ts instanceof OffsetDateTime o) return o.toInstant();
		if (ts instanceof java.time.Instant i) return i;
		return null;
	}

	private static String str(Map<String, Object> b, String k) {
		Object v = b == null ? null : b.get(k);
		return v == null ? null : v.toString();
	}
}

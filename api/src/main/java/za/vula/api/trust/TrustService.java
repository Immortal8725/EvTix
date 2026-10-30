package za.vula.api.trust;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;
import za.vula.api.domain.Organizer;
import za.vula.api.domain.User;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrganizerRepo;

@Service
public class TrustService {
	private static final ObjectMapper JSON = new ObjectMapper();
	private final JdbcTemplate db;
	private final EventRepo events;
	private final OrganizerRepo organizers;

	public TrustService(JdbcTemplate db, EventRepo events, OrganizerRepo organizers) {
		this.db = db;
		this.events = events;
		this.organizers = organizers;
	}

	static OffsetDateTime eventEnd(Event e) {
		if (e.getEndDateTime() != null) {
			return e.getEndDateTime();
		}
		return e.getStartDateTime() == null ? null : e.getStartDateTime().plusHours(6);
	}

	private Event event(UUID id) {
		return events.findById(id).orElseThrow(() -> ApiException.notFound("Event not found"));
	}

	// ---------- Reviews ----------

	@Transactional
	public Map<String, Object> review(User user, UUID eventId, Map<String, Object> body) {
		Event e = event(eventId);
		Integer attended = db.queryForObject("""
				SELECT count(*) FROM tickets WHERE event_id = ? AND user_id = ? AND (scan_count > 0 OR status = 'used')
				""", Integer.class, eventId, user.getId());
		TrustRules.requireCanReview(attended != null && attended > 0, eventEnd(e), OffsetDateTime.now());
		int rating = TrustRules.rating(body.get("rating"));
		String comment = TrustRules.text(body.get("comment"), 1000);
		db.update("""
				INSERT INTO event_reviews (id, event_id, organizer_id, user_id, rating, comment)
				VALUES (?, ?, ?, ?, ?, ?)
				ON CONFLICT (event_id, user_id) DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, created_at = now()
				""", UUID.randomUUID(), eventId, e.getOrganizerId(), user.getId(), rating, comment);
		return reviews(eventId, user);
	}

	public Map<String, Object> reviews(UUID eventId, User viewer) {
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT r.id, r.rating, r.comment, r.created_at, coalesce(u.first_name, 'Guest') AS name
				FROM event_reviews r JOIN users u ON u.id = r.user_id
				WHERE r.event_id = ? AND r.status = 'visible' ORDER BY r.created_at DESC LIMIT 50
				""", eventId);
		Map<String, Object> out = summary(rows);
		boolean canReview = false;
		if (viewer != null) {
			Event e = event(eventId);
			Integer attended = db.queryForObject("""
					SELECT count(*) FROM tickets WHERE event_id = ? AND user_id = ? AND (scan_count > 0 OR status = 'used')
					""", Integer.class, eventId, viewer.getId());
			OffsetDateTime end = eventEnd(e);
			canReview = attended != null && attended > 0 && end != null && !OffsetDateTime.now().isBefore(end);
		}
		out.put("canReview", canReview);
		return out;
	}

	public Map<String, Object> organiserReviews(String slug) {
		Organizer o = organizers.findBySlug(slug).orElseThrow(() -> ApiException.notFound("Organiser not found"));
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT r.id, r.rating, r.comment, r.created_at, coalesce(u.first_name, 'Guest') AS name, e.title AS event_title, e.slug AS event_slug
				FROM event_reviews r JOIN users u ON u.id = r.user_id JOIN events e ON e.id = r.event_id
				WHERE r.organizer_id = ? AND r.status = 'visible' ORDER BY r.created_at DESC LIMIT 50
				""", o.getId());
		return summary(rows);
	}

	private static Map<String, Object> summary(List<Map<String, Object>> rows) {
		List<Integer> ratings = new ArrayList<>();
		List<Map<String, Object>> list = new ArrayList<>();
		for (Map<String, Object> r : rows) {
			ratings.add(((Number) r.get("rating")).intValue());
			Map<String, Object> m = new LinkedHashMap<>();
			r.forEach((k, v) -> m.put(camel(k), v instanceof Timestamp t ? t.toInstant().atOffset(ZoneOffset.UTC).toString() : v));
			list.add(m);
		}
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("average", TrustRules.average(ratings));
		out.put("count", ratings.size());
		out.put("reviews", list);
		return out;
	}

	public List<Map<String, Object>> adminReviews(String status) {
		return camelRows(db.queryForList("""
				SELECT r.id, r.rating, r.comment, r.status, r.created_at, coalesce(u.first_name, 'Guest') AS name, e.title AS event_title
				FROM event_reviews r JOIN users u ON u.id = r.user_id JOIN events e ON e.id = r.event_id
				WHERE (? = 'all' OR r.status = ?) ORDER BY r.created_at DESC LIMIT 200
				""", status, status));
	}

	public Map<String, Object> moderateReview(UUID id, String status) {
		if (!TrustRules.REVIEW_STATUSES.contains(status)) {
			throw ApiException.bad("Status must be visible or hidden");
		}
		if (db.update("UPDATE event_reviews SET status = ?, moderated_at = now() WHERE id = ?", status, id) != 1) {
			throw ApiException.notFound("Review not found");
		}
		return Map.of("id", id, "status", status);
	}

	// ---------- Checkout questions ----------

	public List<TrustRules.Question> questionList(UUID eventId) {
		return db.query("""
				SELECT id, ticket_type_id, label, kind, options, required, purpose FROM event_questions
				WHERE event_id = ? ORDER BY sort_order
				""", (rs, i) -> new TrustRules.Question(rs.getString("id"), rs.getString("ticket_type_id"), rs.getString("label"),
				rs.getString("kind"), options(rs.getString("options")), rs.getBoolean("required"), rs.getString("purpose")), eventId);
	}

	public Map<String, Object> questions(UUID eventId) {
		List<Map<String, Object>> list = new ArrayList<>();
		for (TrustRules.Question q : questionList(eventId)) {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("id", q.id());
			m.put("ticketTypeId", q.ticketTypeId());
			m.put("label", q.label());
			m.put("kind", q.kind());
			m.put("options", q.options());
			m.put("required", q.required());
			m.put("purpose", q.purpose());
			list.add(m);
		}
		return Map.of("questions", list);
	}

	@Transactional
	@SuppressWarnings("unchecked")
	public Map<String, Object> saveQuestions(Event e, Map<String, Object> body) {
		Object raw = body.get("questions");
		List<Object> list = raw instanceof List<?> l ? (List<Object>) l : List.of();
		if (list.size() > 15) {
			throw ApiException.bad("Up to 15 questions per event");
		}
		Set<String> types = new HashSet<>(db.queryForList("SELECT id::text FROM ticket_types WHERE event_id = ?", String.class, e.getId()));
		List<TrustRules.Question> clean = new ArrayList<>();
		for (Object o : list) {
			TrustRules.Question q = TrustRules.question((Map<String, Object>) o);
			if (q.ticketTypeId() != null && !types.contains(q.ticketTypeId())) {
				throw ApiException.bad("That ticket type is not on this event");
			}
			clean.add(q);
		}
		Map<String, String> keep = new HashMap<>();
		for (TrustRules.Question old : questionList(e.getId())) {
			keep.put(old.label() + "|" + old.kind(), old.id());
		}
		Set<String> kept = new HashSet<>();
		for (TrustRules.Question q : clean) {
			kept.add(q.label() + "|" + q.kind());
		}
		keep.forEach((k, id) -> {
			if (!kept.contains(k)) {
				db.update("DELETE FROM event_questions WHERE id = ?::uuid", id);
			}
		});
		int sort = 0;
		for (TrustRules.Question q : clean) {
			String existing = keep.get(q.label() + "|" + q.kind());
			UUID tt = q.ticketTypeId() == null ? null : UUID.fromString(q.ticketTypeId());
			if (existing != null) {
				db.update("UPDATE event_questions SET ticket_type_id = ?, options = ?, required = ?, purpose = ?, sort_order = ? WHERE id = ?::uuid",
						tt, write(q.options()), q.required(), q.purpose(), sort++, existing);
			} else {
				db.update("""
						INSERT INTO event_questions (id, event_id, ticket_type_id, label, kind, options, required, purpose, sort_order)
						VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
						""", UUID.randomUUID(), e.getId(), tt, q.label(), q.kind(), write(q.options()), q.required(), q.purpose(), sort++);
			}
		}
		return questions(e.getId());
	}

	@Transactional
	@SuppressWarnings("unchecked")
	public Map<String, Object> answer(User user, UUID orderId, Map<String, Object> body) {
		Map<String, Object> order = db.queryForList("SELECT user_id, event_id, status FROM orders WHERE id = ?", orderId).stream().findFirst()
				.orElseThrow(() -> ApiException.notFound("Order not found"));
		if (!user.getId().equals(order.get("user_id"))) {
			throw ApiException.forbidden("Not your order");
		}
		if (!"held".equals(order.get("status")) && !"pending".equals(order.get("status"))) {
			throw ApiException.bad("Answers can only change before payment");
		}
		Set<String> types = new HashSet<>(db.queryForList("SELECT ticket_type_id::text FROM order_items WHERE order_id = ?", String.class, orderId));
		Map<String, Object> given = body.get("answers") instanceof Map<?, ?> m ? (Map<String, Object>) m : Map.of();
		db.update("DELETE FROM order_answers WHERE order_id = ?", orderId);
		int saved = 0;
		for (TrustRules.Question q : questionList((UUID) order.get("event_id"))) {
			if (!TrustRules.applies(q, types)) {
				continue;
			}
			String a = TrustRules.answer(q, given.get(q.id()));
			if (!a.isEmpty()) {
				db.update("INSERT INTO order_answers (order_id, question_id, answer) VALUES (?, ?::uuid, ?)", orderId, q.id(), a);
				saved++;
			}
		}
		return Map.of("saved", saved);
	}

	/** The questions that apply to this order, with any answers already saved. Owner only. */
	public Map<String, Object> orderQuestions(User user, UUID orderId) {
		Map<String, Object> order = db.queryForList("SELECT user_id, event_id FROM orders WHERE id = ?", orderId).stream().findFirst()
				.orElseThrow(() -> ApiException.notFound("Order not found"));
		if (!user.getId().equals(order.get("user_id"))) {
			throw ApiException.forbidden("Not your order");
		}
		Set<String> types = new HashSet<>(db.queryForList("SELECT ticket_type_id::text FROM order_items WHERE order_id = ?", String.class, orderId));
		Map<String, String> saved = new HashMap<>();
		db.queryForList("SELECT question_id::text AS qid, answer FROM order_answers WHERE order_id = ?", orderId)
				.forEach(r -> saved.put((String) r.get("qid"), (String) r.get("answer")));
		List<Map<String, Object>> list = new ArrayList<>();
		for (TrustRules.Question q : questionList((UUID) order.get("event_id"))) {
			if (!TrustRules.applies(q, types)) {
				continue;
			}
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("id", q.id());
			m.put("label", q.label());
			m.put("kind", q.kind());
			m.put("options", q.options());
			m.put("required", q.required());
			m.put("purpose", q.purpose());
			m.put("answer", saved.getOrDefault(q.id(), ""));
			list.add(m);
		}
		return Map.of("questions", list, "answered", !saved.isEmpty());
	}

	/** Payment and free claims wait until every required question for this order has an answer. */
	@SuppressWarnings("unchecked")
	public void requireAnswered(User user, UUID orderId) {
		List<UUID> owner = db.queryForList("SELECT user_id FROM orders WHERE id = ?", UUID.class, orderId);
		if (owner.isEmpty() || !owner.get(0).equals(user.getId())) {
			return; // the normal payment checks deal with missing or someone else's order (door till, split pay)
		}
		Map<String, Object> view = orderQuestions(user, orderId);
		for (Map<String, Object> q : (List<Map<String, Object>>) view.get("questions")) {
			if (Boolean.TRUE.equals(q.get("required")) && String.valueOf(q.get("answer")).isBlank()) {
				throw ApiException.bad("Please answer the organiser's questions first: " + q.get("label"));
			}
		}
	}

	public String attendeesCsv(Event e) {
		List<TrustRules.Question> qs = questionList(e.getId());
		StringBuilder sb = new StringBuilder("Booking reference,Name,Ticket type,Seat,Status,Scanned");
		for (TrustRules.Question q : qs) {
			sb.append(',').append(TrustRules.csv(q.label()));
		}
		sb.append('\n');
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT t.order_id, t.booking_reference, coalesce(t.holder_name, trim(coalesce(u.first_name,'') || ' ' || coalesce(u.last_name,''))) AS name,
				tt.name AS type_name, t.seat_label, t.status, t.scan_count
				FROM tickets t JOIN users u ON u.id = t.user_id JOIN ticket_types tt ON tt.id = t.ticket_type_id
				WHERE t.event_id = ? AND t.status IN ('valid','used') ORDER BY t.created_at
				""", e.getId());
		Map<Object, Map<String, String>> answers = new HashMap<>();
		db.queryForList("""
				SELECT a.order_id, a.question_id::text AS qid, a.answer FROM order_answers a JOIN orders o ON o.id = a.order_id WHERE o.event_id = ?
				""", e.getId()).forEach(r -> answers.computeIfAbsent(r.get("order_id"), k -> new HashMap<>()).put((String) r.get("qid"), (String) r.get("answer")));
		for (Map<String, Object> r : rows) {
			sb.append(TrustRules.csv(r.get("booking_reference"))).append(',').append(TrustRules.csv(r.get("name"))).append(',')
					.append(TrustRules.csv(r.get("type_name"))).append(',').append(TrustRules.csv(r.get("seat_label"))).append(',')
					.append(TrustRules.csv(r.get("status"))).append(',').append(((Number) r.get("scan_count")).intValue() > 0 ? "Yes" : "No");
			Map<String, String> mine = answers.getOrDefault(r.get("order_id"), Map.of());
			for (TrustRules.Question q : qs) {
				sb.append(',').append(TrustRules.csv(mine.get(q.id())));
			}
			sb.append('\n');
		}
		return sb.toString();
	}

	// ---------- Support ----------

	public Map<String, Object> supportRequest(User user, Map<String, Object> body) {
		String name = TrustRules.text(body.get("name"), 120);
		String contact = TrustRules.text(body.get("contact"), 160);
		String message = TrustRules.text(body.get("message"), 2000);
		if (name.isBlank() || contact.isBlank() || message.length() < 10) {
			throw ApiException.bad("Add your name, a phone or email, and a message of at least 10 characters");
		}
		UUID eventId = null;
		Object ev = body.get("eventId");
		if (ev != null && !ev.toString().isBlank()) {
			try {
				eventId = UUID.fromString(ev.toString());
			} catch (IllegalArgumentException ignored) {
			}
		}
		UUID id = UUID.randomUUID();
		db.update("INSERT INTO support_requests (id, user_id, name, contact, topic, event_id, message) VALUES (?, ?, ?, ?, ?, ?, ?)",
				id, user == null ? null : user.getId(), name, contact, TrustRules.topic(body.get("topic")), eventId, message);
		return Map.of("id", id, "reference", "AZS-" + id.toString().substring(0, 8).toUpperCase(), "status", "open");
	}

	public List<Map<String, Object>> adminSupport(String status) {
		return camelRows(db.queryForList("""
				SELECT s.id, s.name, s.contact, s.topic, s.message, s.status, s.admin_note, s.created_at, s.updated_at, e.title AS event_title
				FROM support_requests s LEFT JOIN events e ON e.id = s.event_id
				WHERE (? = 'all' OR s.status = ?) ORDER BY s.created_at DESC LIMIT 200
				""", status, status));
	}

	public Map<String, Object> updateSupport(UUID id, Map<String, Object> body) {
		String status = TrustRules.text(body.get("status"), 20);
		TrustRules.requireSupportStatus(status);
		if (db.update("UPDATE support_requests SET status = ?, admin_note = ?, updated_at = now() WHERE id = ?", status,
				TrustRules.text(body.get("note"), 1000), id) != 1) {
			throw ApiException.notFound("Request not found");
		}
		return Map.of("id", id, "status", status);
	}

	// ---------- API keys ----------

	public Organizer organiser(User user) {
		Organizer o = organizers.findByUserId(user.getId()).orElseThrow(() -> ApiException.forbidden("Organisers only"));
		if (!o.isApproved()) {
			throw ApiException.forbidden("Your organiser account is not approved yet");
		}
		return o;
	}

	public List<Map<String, Object>> keys(Organizer o) {
		return camelRows(db.queryForList("""
				SELECT id, name, prefix, created_at, last_used_at, revoked_at FROM organizer_api_keys WHERE organizer_id = ? ORDER BY created_at DESC
				""", o.getId()));
	}

	public Map<String, Object> createKey(Organizer o, Map<String, Object> body) {
		String name = TrustRules.text(body.get("name"), 80);
		Integer live = db.queryForObject("SELECT count(*) FROM organizer_api_keys WHERE organizer_id = ? AND revoked_at IS NULL", Integer.class, o.getId());
		if (live != null && live >= 5) {
			throw ApiException.bad("Revoke an old key first (max 5)");
		}
		String key = TrustRules.newKey();
		UUID id = UUID.randomUUID();
		db.update("INSERT INTO organizer_api_keys (id, organizer_id, name, prefix, key_hash) VALUES (?, ?, ?, ?, ?)", id, o.getId(),
				name.isBlank() ? "My website" : name, TrustRules.prefix(key), TrustRules.hash(key));
		return Map.of("id", id, "key", key, "prefix", TrustRules.prefix(key), "note", "Copy this key now. We only keep a scrambled copy and can't show it again.");
	}

	public Map<String, Object> revokeKey(Organizer o, UUID id) {
		if (db.update("UPDATE organizer_api_keys SET revoked_at = now() WHERE id = ? AND organizer_id = ? AND revoked_at IS NULL", id, o.getId()) != 1) {
			throw ApiException.notFound("Key not found");
		}
		return Map.of("id", id, "revoked", true);
	}

	/** Read-only public events feed for the organiser who owns the key. */
	public Map<String, Object> publicEvents(String key, String base) {
		if (!TrustRules.wellFormed(key)) {
			throw ApiException.unauthorized("Send a valid X-Api-Key header");
		}
		UUID org = db.queryForList("SELECT organizer_id FROM organizer_api_keys WHERE key_hash = ? AND revoked_at IS NULL", UUID.class, TrustRules.hash(key))
				.stream().findFirst().orElseThrow(() -> ApiException.unauthorized("This key is wrong or has been revoked"));
		db.update("UPDATE organizer_api_keys SET last_used_at = now() WHERE key_hash = ?", TrustRules.hash(key));
		List<Map<String, Object>> list = new ArrayList<>();
		for (Map<String, Object> r : db.queryForList("""
				SELECT e.id, e.title, e.slug, e.start_date_time, e.end_date_time, e.venue_name, e.city, e.sold_out, e.banner_image_url,
				(SELECT min(price) FROM ticket_types t WHERE t.event_id = e.id AND t.active) AS from_price
				FROM events e WHERE e.organizer_id = ? AND e.status = 'published' AND coalesce(e.end_date_time, e.start_date_time) > now()
				ORDER BY e.start_date_time LIMIT 100
				""", org)) {
			Map<String, Object> m = new LinkedHashMap<>();
			r.forEach((k, v) -> m.put(camel(k), v instanceof Timestamp t ? t.toInstant().atOffset(ZoneOffset.UTC).toString() : v));
			m.put("url", base + "/events/" + r.get("slug"));
			m.put("embedUrl", base + "/embed/" + r.get("slug"));
			list.add(m);
		}
		return Map.of("events", list, "count", list.size());
	}

	// ---------- helpers ----------

	static String camel(String col) {
		StringBuilder sb = new StringBuilder();
		boolean up = false;
		for (char c : col.toCharArray()) {
			if (c == '_') {
				up = true;
			} else {
				sb.append(up ? Character.toUpperCase(c) : c);
				up = false;
			}
		}
		return sb.toString();
	}

	private static List<Map<String, Object>> camelRows(List<Map<String, Object>> rows) {
		List<Map<String, Object>> out = new ArrayList<>();
		for (Map<String, Object> r : rows) {
			Map<String, Object> m = new LinkedHashMap<>();
			r.forEach((k, v) -> m.put(camel(k), v instanceof Timestamp t ? t.toInstant().atOffset(ZoneOffset.UTC).toString() : v));
			out.add(m);
		}
		return out;
	}

	private static List<String> options(String json) {
		if (json == null || json.isBlank()) {
			return List.of();
		}
		try {
			return JSON.readValue(json, new TypeReference<List<String>>() {});
		} catch (Exception e) {
			return List.of();
		}
	}

	private static String write(Object o) {
		try {
			return JSON.writeValueAsString(o);
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}
}

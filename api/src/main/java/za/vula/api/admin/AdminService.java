package za.vula.api.admin;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.common.Util;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.User;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;
import za.vula.api.security.StaffPermission;
import za.vula.api.service.CommerceService;

/**
 * Admin and super admin console. Every call checks the permission against the role stored in the database
 * (not only the token), and every sensitive action is written to audit_trail with the actor.
 */
@Service
public class AdminService {
	static final Set<String> SETTING_KEYS = Set.of("fee_percentage", "fee_fixed", "admin_refund_limit",
			"payout_rolling_hours", "payment_providers", "countries", "cities");

	private final NamedParameterJdbcTemplate db;
	private final UserRepo users;
	private final CommerceService commerce;
	private final VulaProperties props;
	private final ObjectMapper mapper = new ObjectMapper();

	public AdminService(NamedParameterJdbcTemplate db, UserRepo users, CommerceService commerce, VulaProperties props) {
		this.db = db;
		this.users = users;
		this.commerce = commerce;
		this.props = props;
	}

	/** Checks the token role and the database role. Returns the acting user. */
	public User actor(StaffPermission permission) {
		AuthUser au = AuthUser.current();
		AccessPolicy.require(au, permission);
		User u = users.findById(au.id()).orElseThrow(() -> ApiException.forbidden("Admin only"));
		if (!u.isActive() || !AccessPolicy.allows(u.getRole(), permission)) {
			throw ApiException.forbidden(permission.superAdminOnly() ? "Super admin only" : "Admin only");
		}
		return u;
	}

	public void audit(User actor, String action, String entityType, UUID entityId, Map<String, Object> detail) {
		Map<String, Object> d = new LinkedHashMap<>();
		d.put("actorRole", actor.getRole());
		d.put("actorPhone", actor.getPhone());
		if (detail != null) {
			d.putAll(detail);
		}
		String json;
		try {
			json = mapper.writeValueAsString(d);
		} catch (Exception e) {
			json = "{}";
		}
		db.update("INSERT INTO audit_trail (user_id, action, entity_type, entity_id, detail) "
				+ "VALUES (:u, :a, :t, :e, CAST(:d AS jsonb))",
				new MapSqlParameterSource().addValue("u", actor.getId()).addValue("a", action)
						.addValue("t", entityType).addValue("e", entityId).addValue("d", json));
	}

	// ---------- Admin ----------

	public Map<String, Object> overview() {
		User me = actor(StaffPermission.LOOKUP);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("role", me.getRole());
		out.put("superAdmin", AccessPolicy.isSuperAdmin(me.getRole()));
		out.put("pendingOrganisers", count("SELECT COUNT(*) FROM organizers WHERE status = 'pending_review'"));
		out.put("openReports", count("SELECT COUNT(*) FROM admin_reports WHERE status = 'open'"));
		out.put("liveEvents", count("SELECT COUNT(*) FROM events WHERE status = 'published'"));
		out.put("activeEvents", count("SELECT COUNT(*) FROM events WHERE status = 'published' AND end_date_time > CURRENT_TIMESTAMP"));
		MapSqlParameterSource today = new MapSqlParameterSource("since", startOfDaySast(java.time.Instant.now()));
		Map<String, Object> sales = db.queryForMap("SELECT COUNT(*) AS n, COALESCE(SUM(total), 0) AS gross FROM orders "
				+ "WHERE status IN ('paid', 'completed') AND created_at >= :since", today);
		out.put("todayOrders", ((Number) sales.get("n")).longValue());
		out.put("todaySales", sales.get("gross"));
		out.put("adminRefundLimit", refundLimit());
		if (AccessPolicy.isSuperAdmin(me.getRole())) {
			out.put("pendingPayouts", count("SELECT COUNT(*) FROM payouts WHERE status = 'pending'"));
		}
		return out;
	}

	public List<Map<String, Object>> pendingOrganisers() {
		actor(StaffPermission.ORGANISER_REVIEW);
		return db.queryForList("SELECT o.id, o.business_name AS \"businessName\", o.business_type AS \"businessType\", "
				+ "o.contact_email AS \"contactEmail\", o.status, o.created_at AS \"createdAt\", u.first_name AS \"firstName\", "
				+ "u.last_name AS \"lastName\", u.phone FROM organizers o JOIN users u ON u.id = o.user_id "
				+ "WHERE o.status = 'pending_review' ORDER BY o.created_at", Map.of());
	}

	@Transactional
	public Map<String, Object> reviewOrganiser(UUID id, boolean approve, String reason) {
		User me = actor(StaffPermission.ORGANISER_REVIEW);
		String status = currentOrganiserStatus(id);
		if (za.vula.api.applications.ApplicationRules.organiserReview(status, approve)
				== za.vula.api.applications.ApplicationRules.Decision.APPLY) {
			if (!approve) {
				reason = za.vula.api.applications.ApplicationRules.declineReason(reason);
			}
			db.update("UPDATE organizers SET status = :s, rejection_reason = :r, approved_at = "
					+ (approve ? "NOW()" : "NULL") + ", updated_at = NOW() WHERE id = :id",
					new MapSqlParameterSource().addValue("s", approve ? "approved" : "rejected")
							.addValue("r", approve ? null : reason).addValue("id", id));
			audit(me, approve ? "organiser.approve" : "organiser.reject", "organizer", id,
					reason == null ? Map.of() : Map.of("reason", reason));
		}
		if (approve) grantOrganiserRole(me, id);
		return Map.of("id", id, "status", approve ? "approved" : "rejected");
	}

	public List<Map<String, Object>> events(String status) {
		actor(StaffPermission.EVENT_REVIEW);
		String where = status == null || status.isBlank() ? "" : " WHERE e.status = :s";
		return db.queryForList("SELECT e.id, e.title, e.slug, e.status, e.city, e.country, e.start_date_time AS \"startDateTime\", "
				+ "e.takedown_reason AS \"takedownReason\", e.featured, e.featured_until AS \"featuredUntil\", "
				+ "e.featured_rank AS \"featuredRank\", o.business_name AS \"organiser\", "
				+ "(SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id) AS \"ticketsIssued\" "
				+ "FROM events e JOIN organizers o ON o.id = e.organizer_id" + where
				+ " ORDER BY e.start_date_time DESC LIMIT 100", new MapSqlParameterSource("s", status));
	}

	@Transactional
	public Map<String, Object> takedown(UUID eventId, String reason) {
		User me = actor(StaffPermission.EVENT_TAKEDOWN);
		if (reason == null || reason.isBlank()) {
			throw ApiException.bad("Give a reason for the takedown");
		}
		int n = db.update("UPDATE events SET status = 'taken_down', takedown_reason = :r, updated_at = NOW() WHERE id = :id",
				new MapSqlParameterSource().addValue("r", reason).addValue("id", eventId));
		if (n == 0) throw ApiException.notFound("Event not found");
		audit(me, "event.takedown", "event", eventId, Map.of("reason", reason));
		return Map.of("id", eventId, "status", "taken_down");
	}

	@Transactional
	public Map<String, Object> setFeatured(UUID eventId, Map<String, Object> body) {
		User me = actor(StaffPermission.FEATURE_EVENTS);
		boolean on = body.get("featured") == null || Boolean.parseBoolean(body.get("featured").toString());
		java.time.OffsetDateTime until = null;
		Object u = body.get("featuredUntil");
		if (on && u != null && !u.toString().isBlank()) {
			try {
				until = java.time.OffsetDateTime.parse(u.toString());
			} catch (java.time.format.DateTimeParseException ex) {
				throw ApiException.bad("featuredUntil must be an ISO date-time");
			}
		}
		int rank = 0;
		Object r = body.get("featuredRank");
		if (on && r != null && !r.toString().isBlank()) {
			try {
				rank = Integer.parseInt(r.toString().trim());
			} catch (NumberFormatException ex) {
				throw ApiException.bad("featuredRank must be a whole number");
			}
			if (rank < 0 || rank > 1000) throw ApiException.bad("featuredRank must be between 0 and 1000");
		}
		int n = db.update("UPDATE events SET featured = :f, featured_until = :u, featured_rank = :r, updated_at = NOW() WHERE id = :id",
				new MapSqlParameterSource().addValue("f", on).addValue("u", until).addValue("r", rank).addValue("id", eventId));
		if (n == 0) throw ApiException.notFound("Event not found");
		Map<String, Object> detail = new LinkedHashMap<>();
		detail.put("featured", on);
		detail.put("featuredUntil", until == null ? "" : until.toString());
		detail.put("featuredRank", rank);
		audit(me, on ? "event.feature" : "event.unfeature", "event", eventId, detail);
		Map<String, Object> out = new LinkedHashMap<>(detail);
		out.put("id", eventId);
		return out;
	}

	@Transactional
	public Map<String, Object> restore(UUID eventId) {
		User me = actor(StaffPermission.EVENT_TAKEDOWN);
		int n = db.update("UPDATE events SET status = 'published', takedown_reason = NULL, updated_at = NOW() "
				+ "WHERE id = :id AND status = 'taken_down'", new MapSqlParameterSource("id", eventId));
		if (n == 0) throw ApiException.bad("Only a taken-down event can be restored");
		audit(me, "event.restore", "event", eventId, Map.of());
		return Map.of("id", eventId, "status", "published");
	}

	public List<Map<String, Object>> reports(String status) {
		actor(StaffPermission.REPORTS);
		String s = status == null || status.isBlank() ? "open" : status;
		return db.queryForList("SELECT r.id, r.kind, r.subject_type AS \"subjectType\", r.subject_id AS \"subjectId\", "
				+ "r.order_id AS \"orderId\", r.reason, r.status, r.resolution, r.created_at AS \"createdAt\", "
				+ "COALESCE(u.first_name, 'Someone') AS \"reporter\" FROM admin_reports r LEFT JOIN users u ON u.id = r.reporter_id "
				+ "WHERE (:s = 'all' OR r.status = :s) ORDER BY r.created_at DESC LIMIT 100", new MapSqlParameterSource("s", s));
	}

	@Transactional
	public Map<String, Object> resolveReport(UUID id, String outcome, String resolution) {
		User me = actor(StaffPermission.REPORTS);
		String status = "dismissed".equals(outcome) ? "dismissed" : "resolved";
		if (resolution == null || resolution.isBlank()) throw ApiException.bad("Add a short resolution note");
		int n = db.update("UPDATE admin_reports SET status = :s, resolution = :r, resolved_by = :u, resolved_at = NOW() "
				+ "WHERE id = :id AND status = 'open'", new MapSqlParameterSource().addValue("s", status)
						.addValue("r", resolution).addValue("u", me.getId()).addValue("id", id));
		if (n == 0) throw ApiException.bad("Report is not open");
		audit(me, "report." + status, "admin_report", id, Map.of("resolution", resolution));
		return Map.of("id", id, "status", status);
	}

	public Map<String, Object> lookup(String q) {
		actor(StaffPermission.LOOKUP);
		if (q == null || q.isBlank()) throw ApiException.bad("Enter a booking reference, order number or phone");
		String term = q.trim();
		MapSqlParameterSource p = new MapSqlParameterSource().addValue("ref", term.toUpperCase());
		String where;
		UUID asId = null;
		try {
			asId = UUID.fromString(term);
		} catch (IllegalArgumentException ignored) {
		}
		if (asId != null) {
			p.addValue("id", asId);
			where = "o.id = :id";
		} else if (term.replaceAll("[\\s+]", "").matches("\\d{9,12}")) {
			String phone;
			try {
				phone = Util.normalizePhone(term);
			} catch (ApiException e) {
				phone = term;
			}
			p.addValue("phone", phone);
			where = "u.phone = :phone";
		} else {
			where = "o.id IN (SELECT order_id FROM tickets WHERE booking_reference = :ref)";
		}
		List<Map<String, Object>> orders = db.queryForList("SELECT o.id, o.status, o.total, o.payment_method AS \"paymentMethod\", "
				+ "o.created_at AS \"createdAt\", e.title AS \"eventTitle\", u.first_name AS \"buyerFirstName\", u.phone AS \"buyerPhone\", "
				+ "(SELECT string_agg(t.booking_reference || ':' || t.status, ',') FROM tickets t WHERE t.order_id = o.id) AS \"tickets\" "
				+ "FROM orders o JOIN users u ON u.id = o.user_id JOIN events e ON e.id = o.event_id WHERE " + where
				+ " ORDER BY o.created_at DESC LIMIT 25", p);
		return Map.of("orders", orders, "adminRefundLimit", refundLimit());
	}

	@Transactional
	public Map<String, Object> refund(UUID orderId, String reason) {
		User me = actor(StaffPermission.REFUND_SMALL);
		BigDecimal total = db.queryForObject("SELECT total FROM orders WHERE id = :id", new MapSqlParameterSource("id", orderId),
				BigDecimal.class);
		if (total == null) throw ApiException.notFound("Order not found");
		boolean large = total.compareTo(refundLimit()) > 0;
		if (large) {
			me = actor(StaffPermission.REFUND_LARGE);
		}
		if (reason == null || reason.isBlank()) throw ApiException.bad("Give a reason for the refund");
		Map<String, Object> out = commerce.refundOrder(me, orderId, reason);
		audit(me, large ? "refund.large" : "refund.small", "order", orderId,
				Map.of("amount", total.toPlainString(), "reason", reason));
		return out;
	}

	// ---------- Super admin ----------

	public List<Map<String, Object>> admins() {
		actor(StaffPermission.MANAGE_ADMINS);
		return db.queryForList("SELECT id, phone, first_name AS \"firstName\", last_name AS \"lastName\", CASE WHEN (',' || roles || ',') LIKE '%,super_admin,%' THEN 'super_admin' ELSE 'admin' END AS role, roles, is_active AS \"active\" "
				+ "FROM users WHERE (',' || roles || ',') LIKE '%,admin,%' OR (',' || roles || ',') LIKE '%,super_admin,%' ORDER BY role DESC, first_name", Map.of());
	}

	@Transactional
	public Map<String, Object> addAdmin(String rawPhone, String role) {
		User me = actor(StaffPermission.MANAGE_ADMINS);
		String r = AccessPolicy.SUPER_ADMIN.equals(role) ? AccessPolicy.SUPER_ADMIN : AccessPolicy.ADMIN;
		String phone = Util.normalizePhone(rawPhone);
		User u = users.findByPhone(phone).orElseThrow(() -> ApiException.notFound(
				"No Azantix account for that number. Ask them to sign in once first."));
		String before = u.getRoles();
		u.grantRole(r);
		users.save(u);
		audit(me, "role.grant", "user", u.getId(), Map.of("role", r, "before", before, "after", u.getRoles()));
		return Map.of("id", u.getId(), "phone", u.getPhone(), "role", r);
	}

	@Transactional
	public Map<String, Object> promote(UUID userId) {
		User me = actor(StaffPermission.MANAGE_ADMINS);
		User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User not found"));
		if (!u.grantedRoles().contains(AccessPolicy.ADMIN)) throw ApiException.bad("Only an admin can be promoted to super admin");
		u.grantRole(AccessPolicy.SUPER_ADMIN);
		users.save(u);
		audit(me, "role.grant", "user", u.getId(), Map.of("role", AccessPolicy.SUPER_ADMIN, "after", u.getRoles()));
		return Map.of("id", u.getId(), "role", AccessPolicy.SUPER_ADMIN, "roles", u.grantedRoles());
	}

	@Transactional
	public Map<String, Object> removeAdmin(UUID userId) {
		User me = actor(StaffPermission.MANAGE_ADMINS);
		if (me.getId().equals(userId)) throw ApiException.bad("You cannot remove yourself");
		User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User not found"));
		if (!u.grantedRoles().contains(AccessPolicy.ADMIN) && !u.grantedRoles().contains(AccessPolicy.SUPER_ADMIN)) {
			throw ApiException.bad("That user is not an admin");
		}
		if (u.grantedRoles().contains(AccessPolicy.SUPER_ADMIN)
				&& count("SELECT COUNT(*) FROM users WHERE (',' || roles || ',') LIKE '%,super_admin,%' AND is_active = true") <= 1) {
			throw ApiException.bad("Keep at least one super admin");
		}
		String before = u.getRoles();
		u.revokeRole(AccessPolicy.ADMIN);
		u.revokeRole(AccessPolicy.SUPER_ADMIN);
		users.save(u);
		audit(me, "role.revoke", "user", u.getId(), Map.of("role", "admin,super_admin", "before", before, "after", u.getRoles()));
		return Map.of("id", u.getId(), "role", "buyer");
	}

	public Map<String, Object> settings() {
		actor(StaffPermission.PLATFORM_SETTINGS);
		Map<String, Object> values = new LinkedHashMap<>();
		db.queryForList("SELECT key, value FROM platform_settings ORDER BY key", Map.of())
				.forEach(r -> values.put(r.get("key").toString(), r.get("value")));
		Map<String, Object> live = new LinkedHashMap<>();
		var pay = props.payments();
		live.put("peach", pay != null && pay.peachLive());
		live.put("paystack", pay != null && pay.paystackLive());
		live.put("mpesa", pay != null && pay.mpesaLive());
		live.put("simulated", za.vula.api.payments.SimulatedPay.active(props));
		return Map.of("settings", values, "providersLive", live, "editable", SETTING_KEYS);
	}

	@Transactional
	public Map<String, Object> updateSettings(Map<String, Object> body) {
		User me = actor(StaffPermission.PLATFORM_SETTINGS);
		Map<String, Object> changed = new HashMap<>();
		for (var e : body.entrySet()) {
			if (!SETTING_KEYS.contains(e.getKey())) throw ApiException.bad("Unknown setting: " + e.getKey());
			String v = String.valueOf(e.getValue()).trim();
			validateSetting(e.getKey(), v);
			db.update("INSERT INTO platform_settings (key, value, updated_by, updated_at) VALUES (:k, :v, :u, NOW()) "
					+ "ON CONFLICT (key) DO UPDATE SET value = :v, updated_by = :u, updated_at = NOW()",
					new MapSqlParameterSource().addValue("k", e.getKey()).addValue("v", v).addValue("u", me.getId()));
			changed.put(e.getKey(), v);
		}
		audit(me, "settings.update", "platform_settings", null, changed);
		return settings();
	}

	static void validateSetting(String key, String v) {
		switch (key) {
			case "fee_percentage" -> {
				BigDecimal d = decimal(v);
				if (d.signum() < 0 || d.compareTo(new BigDecimal("0.2")) > 0) throw ApiException.bad("Fee percentage must be 0 to 0.2");
			}
			case "fee_fixed", "admin_refund_limit" -> {
				if (decimal(v).signum() < 0) throw ApiException.bad(key + " cannot be negative");
			}
			case "payout_rolling_hours" -> {
				if (!v.matches("\\d{1,3}")) throw ApiException.bad("Payout hours must be a whole number");
			}
			default -> {
				if (v.isEmpty() || v.length() > 1000) throw ApiException.bad(key + " must be a short comma-separated list");
			}
		}
	}

	public List<Map<String, Object>> payouts(String status) {
		actor(StaffPermission.PAYOUT_APPROVAL);
		String s = status == null || status.isBlank() ? "pending" : status;
		return db.queryForList("SELECT p.id, p.amount, p.status, p.scheduled_for AS \"scheduledFor\", p.paid_at AS \"paidAt\", p.hold_reason AS \"holdReason\", o.bank_status AS \"bankStatus\", "
				+ "o.business_name AS \"organiser\", e.title AS \"eventTitle\" FROM payouts p JOIN organizers o ON o.id = p.organizer_id "
				+ "LEFT JOIN events e ON e.id = p.event_id WHERE (:s = 'all' OR p.status = :s) ORDER BY p.scheduled_for LIMIT 100",
				new MapSqlParameterSource("s", s));
	}

	@Transactional
	public Map<String, Object> decidePayout(UUID id, boolean approve, String reason) {
		User me = actor(StaffPermission.PAYOUT_APPROVAL);
		String to = approve ? "approved" : "held";
		if (!approve && (reason == null || reason.isBlank())) throw ApiException.bad("Say why the payout is held");
		int n = db.update("UPDATE payouts SET status = :s, hold_reason = :r WHERE id = :id AND status = 'pending'",
				new MapSqlParameterSource().addValue("s", to).addValue("r", approve ? null : reason).addValue("id", id));
		if (n == 0) throw ApiException.bad("Only pending payouts can be decided");
		audit(me, approve ? "payout.approve" : "payout.hold", "payout", id, reason == null ? Map.of() : Map.of("reason", reason));
		return Map.of("id", id, "status", to);
	}

	/** Returns a held payout to the pending queue. Audited. */
	@Transactional
	public Map<String, Object> releasePayout(UUID id) {
		User me = actor(StaffPermission.PAYOUT_APPROVAL);
		int n = db.update("UPDATE payouts SET status = 'pending', hold_reason = NULL WHERE id = :id AND status = 'held'",
				new MapSqlParameterSource("id", id));
		if (n == 0) throw ApiException.bad("Only held payouts can be released");
		audit(me, "payout.release", "payout", id, Map.of());
		return Map.of("id", id, "status", "pending");
	}

	public Map<String, Object> finance() {
		actor(StaffPermission.FINANCE_REPORTS);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("totals", db.queryForMap("SELECT "
				+ "COALESCE(SUM(total) FILTER (WHERE status = 'paid'), 0) AS \"grossPaid\", "
				+ "COALESCE(SUM(platform_fee) FILTER (WHERE status = 'paid'), 0) AS \"platformFees\", "
				+ "COUNT(*) FILTER (WHERE status = 'paid') AS \"paidOrders\", "
				+ "COALESCE(SUM(total) FILTER (WHERE status = 'refunded'), 0) AS \"refunded\" FROM orders", Map.of()));
		out.put("payouts", db.queryForList("SELECT status, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS amount FROM payouts GROUP BY status", Map.of()));
		out.put("byCountry", db.queryForList("SELECT COALESCE(e.country, 'ZA') AS country, COALESCE(e.currency, 'ZAR') AS currency, "
				+ "COALESCE(SUM(o.total), 0) AS gross, COUNT(*) AS orders FROM orders o JOIN events e ON e.id = o.event_id "
				+ "WHERE o.status = 'paid' GROUP BY 1, 2 ORDER BY 3 DESC", Map.of()));
		return out;
	}

	public List<Map<String, Object>> organisers() {
		actor(StaffPermission.ORGANISER_SUSPEND);
		return db.queryForList("SELECT o.id, o.business_name AS \"businessName\", o.status, o.suspension_reason AS \"suspensionReason\", "
				+ "o.total_events AS \"totalEvents\", u.phone FROM organizers o JOIN users u ON u.id = o.user_id ORDER BY o.business_name", Map.of());
	}

	@Transactional
	public Map<String, Object> setOrganiserStanding(UUID id, String action, String reason) {
		User me = actor(StaffPermission.ORGANISER_SUSPEND);
		String to = switch (action) {
			case "suspend" -> "suspended";
			case "ban" -> "banned";
			case "reinstate" -> "approved";
			default -> throw ApiException.bad("Unknown action");
		};
		if (!"reinstate".equals(action) && (reason == null || reason.isBlank())) throw ApiException.bad("Give a reason");
		currentOrganiserStatus(id);
		db.update("UPDATE organizers SET status = :s, suspension_reason = :r, updated_at = NOW() WHERE id = :id",
				new MapSqlParameterSource().addValue("s", to).addValue("r", "reinstate".equals(action) ? null : reason).addValue("id", id));
		audit(me, "organiser." + action, "organizer", id, reason == null ? Map.of() : Map.of("reason", reason));
		return Map.of("id", id, "status", to);
	}

	public List<Map<String, Object>> auditLog(int limit) {
		actor(StaffPermission.AUDIT_LOG);
		int n = Math.max(1, Math.min(limit, 200));
		return db.queryForList("SELECT a.id, a.action, a.entity_type AS \"entityType\", a.entity_id AS \"entityId\", "
				+ "a.detail::text AS detail, a.created_at AS \"createdAt\", COALESCE(u.first_name, '') AS \"actor\", u.role AS \"actorRole\" "
				+ "FROM audit_trail a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.created_at DESC LIMIT " + n, Map.of());
	}

	// ---------- helpers ----------

	BigDecimal refundLimit() {
		List<String> v = db.queryForList("SELECT value FROM platform_settings WHERE key = 'admin_refund_limit'", Map.of(), String.class);
		return v.isEmpty() ? new BigDecimal("1000.00") : decimal(v.get(0));
	}

	/**
	 * An approved business must also hold the organizer role, or the applicant keeps seeing "Waiting for review".
	 * Grants it (idempotent) and closes any pending organizer role request.
	 */
	private void grantOrganiserRole(User me, UUID organiserId) {
		UUID userId = db.queryForObject("SELECT user_id FROM organizers WHERE id = :id",
				new MapSqlParameterSource("id", organiserId), UUID.class);
		User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User not found"));
		if (!u.grantedRoles().contains("organizer")) {
			String before = u.getRoles();
			u.grantRole("organizer");
			users.save(u);
			audit(me, "role.grant", "user", userId, Map.of("role", "organizer", "before", String.valueOf(before),
					"after", String.valueOf(u.getRoles()), "source", "organiser " + organiserId));
		}
		db.update("UPDATE role_requests SET status = 'approved', decided_by = :me, decided_at = NOW() "
				+ "WHERE user_id = :u AND role = 'organizer' AND status = 'pending'",
				new MapSqlParameterSource().addValue("me", me.getId()).addValue("u", userId));
	}

	private String currentOrganiserStatus(UUID id) {
		List<String> s = db.queryForList("SELECT status FROM organizers WHERE id = :id", new MapSqlParameterSource("id", id), String.class);
		if (s.isEmpty()) throw ApiException.notFound("Organiser not found");
		return s.get(0);
	}

	/** Midnight in South Africa for the day containing {@code now}; "today's sales" counts from here. */
	static java.time.OffsetDateTime startOfDaySast(java.time.Instant now) {
		java.time.ZoneId sast = java.time.ZoneId.of("Africa/Johannesburg");
		return now.atZone(sast).toLocalDate().atStartOfDay(sast).toOffsetDateTime();
	}

	private long count(String sql) {
		Long n = db.queryForObject(sql, Map.of(), Long.class);
		return n == null ? 0 : n;
	}

	private static BigDecimal decimal(String v) {
		try {
			return new BigDecimal(v);
		} catch (NumberFormatException e) {
			throw ApiException.bad("Not a number: " + v);
		}
	}
}

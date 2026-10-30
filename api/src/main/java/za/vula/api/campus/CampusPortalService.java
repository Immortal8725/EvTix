package za.vula.api.campus;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.admin.AdminService;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;
import za.vula.api.security.StaffPermission;
import za.vula.api.service.GrowthService;

/**
 * Campus portal: verified students start and join societies, admins approve them, and campus ambassadors (a role
 * only a super admin grants, tied to one campus) see campus-wide counts and endorse new societies. Everyone here
 * sees counts, never member names or phone numbers.
 */
@Service
public class CampusPortalService {
	private static final String PAID = "o.status IN ('paid','completed')";
	private final NamedParameterJdbcTemplate db;
	private final AdminService admin;
	private final GrowthService growth;

	public CampusPortalService(NamedParameterJdbcTemplate db, AdminService admin, GrowthService growth) {
		this.db = db;
		this.admin = admin;
		this.growth = growth;
	}

	// ---- students ----

	public Map<String, Object> home(User me) {
		MapSqlParameterSource p = new MapSqlParameterSource("u", me.getId()).addValue("c", me.getCampus() == null ? "" : me.getCampus());
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("campus", me.getCampus());
		out.put("verified", me.isCampusVerified());
		out.put("societies", me.isCampusVerified() ? db.queryForList(
				"SELECT s.id, s.name, s.slug, s.about, "
						+ "(SELECT COUNT(*) FROM society_members m WHERE m.society_id = s.id) AS members, "
						+ "(SELECT COUNT(*) FROM events e WHERE e.society_id = s.id AND e.status = 'published' AND e.end_date_time > NOW()) AS upcoming, "
						+ "EXISTS (SELECT 1 FROM society_members m WHERE m.society_id = s.id AND m.user_id = :u) AS joined, "
						+ "s.lead_id = :u AS lead "
						+ "FROM campus_societies s WHERE s.status = 'approved' AND lower(s.campus) = lower(:c) ORDER BY lower(s.name)", p) : List.of());
		out.put("mine", db.queryForList("SELECT s.id, s.name, s.slug, s.status, s.reason, s.created_at AS \"createdAt\" "
				+ "FROM campus_societies s WHERE s.lead_id = :u ORDER BY s.created_at DESC", p));
		return out;
	}

	@Transactional
	public Map<String, Object> start(User me, Map<String, Object> body) {
		CampusRules.requireStudent(me.isCampusVerified(), me.getCampus(), null);
		String name = CampusRules.societyName(str(body, "name"));
		MapSqlParameterSource p = new MapSqlParameterSource("u", me.getId()).addValue("c", me.getCampus()).addValue("n", name)
				.addValue("a", CampusRules.about(str(body, "about")));
		Long pending = db.queryForObject("SELECT COUNT(*) FROM campus_societies WHERE lead_id = :u AND status = 'pending'", p, Long.class);
		if (pending != null && pending >= CampusRules.MAX_PENDING_PER_STUDENT) {
			throw ApiException.conflict("You already have a society waiting for review");
		}
		String slug = CampusRules.slug(me.getCampus(), name);
		Long taken = db.queryForObject("SELECT COUNT(*) FROM campus_societies WHERE slug LIKE :s", p.addValue("s", slug + "%"), Long.class);
		p.addValue("slug", taken == null || taken == 0 ? slug : slug + "-" + (taken + 1));
		UUID id;
		try {
			id = db.queryForObject("INSERT INTO campus_societies (campus, name, slug, about, lead_id) VALUES (:c, :n, :slug, :a, :u) RETURNING id", p, UUID.class);
		} catch (DataIntegrityViolationException e) {
			throw ApiException.conflict("A society with that name already exists on your campus");
		}
		db.update("INSERT INTO society_members (society_id, user_id, role) VALUES (:id, :u, 'lead')", p.addValue("id", id));
		return home(me);
	}

	@Transactional
	public Map<String, Object> join(User me, UUID id, boolean joining) {
		Map<String, Object> s = society(id);
		if (!"approved".equals(s.get("status"))) throw ApiException.notFound("Society not found");
		MapSqlParameterSource p = new MapSqlParameterSource("id", id).addValue("u", me.getId());
		if (joining) {
			CampusRules.requireStudent(me.isCampusVerified(), me.getCampus(), (String) s.get("campus"));
			db.update("INSERT INTO society_members (society_id, user_id) VALUES (:id, :u) ON CONFLICT DO NOTHING", p);
		} else {
			if (me.getId().equals(s.get("lead_id"))) throw ApiException.conflict("The society lead can't leave. Ask an admin to hand it over.");
			db.update("DELETE FROM society_members WHERE society_id = :id AND user_id = :u", p);
		}
		return home(me);
	}

	/** The lead's view: counts only, plus the lead's own events they can host under the society. */
	public Map<String, Object> manage(User me, UUID id) {
		Map<String, Object> s = managerOnly(me, id);
		MapSqlParameterSource p = new MapSqlParameterSource("id", id).addValue("u", me.getId());
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("id", id);
		out.put("name", s.get("name"));
		out.put("campus", s.get("campus"));
		out.put("status", s.get("status"));
		out.put("reason", s.get("reason"));
		out.put("isLead", me.getId().equals(s.get("lead_id")));
		out.put("profile", SocietyProfile.view(s));
		out.put("admins", db.queryForList("SELECT u.id, COALESCE(u.first_name, 'Member') AS name FROM society_members m JOIN users u ON u.id = m.user_id "
				+ "WHERE m.society_id = :id AND m.role = 'admin' ORDER BY m.joined_at", p));
		out.put("members", count("SELECT COUNT(*) FROM society_members WHERE society_id = :id", p));
		out.put("joinedLast30Days", count("SELECT COUNT(*) FROM society_members WHERE society_id = :id AND joined_at > NOW() - INTERVAL '30 days'", p));
		out.put("events", db.queryForList("SELECT e.id, e.title, e.slug, e.start_date_time AS \"startDateTime\", e.status, "
				+ "(SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status <> 'cancelled') AS tickets, "
				+ "(SELECT COUNT(*) FROM tickets t JOIN society_members m ON m.user_id = t.user_id AND m.society_id = :id "
				+ "  WHERE t.event_id = e.id AND t.status <> 'cancelled') AS \"memberTickets\" "
				+ "FROM events e WHERE e.society_id = :id ORDER BY e.start_date_time DESC", p));
		out.put("hostable", db.queryForList("SELECT e.id, e.title, e.start_date_time AS \"startDateTime\" FROM events e "
				+ "JOIN organizers o ON o.id = e.organizer_id WHERE o.user_id = :u AND e.society_id IS NULL AND e.end_date_time > NOW() "
				+ "ORDER BY e.start_date_time", p));
		return out;
	}

	@Transactional
	public Map<String, Object> host(User me, UUID id, UUID eventId, boolean link) {
		Map<String, Object> s = managerOnly(me, id);
		if (!"approved".equals(s.get("status"))) throw ApiException.conflict("Your society needs approval before it can host events");
		MapSqlParameterSource p = new MapSqlParameterSource("id", id).addValue("e", eventId).addValue("u", me.getId());
		Long owns = db.queryForObject("SELECT COUNT(*) FROM events e JOIN organizers o ON o.id = e.organizer_id WHERE e.id = :e AND o.user_id = :u", p, Long.class);
		if (owns == null || owns == 0) throw ApiException.forbidden("You can only host your own events");
		int n = link
				? db.update("UPDATE events SET society_id = :id WHERE id = :e AND society_id IS NULL", p)
				: db.update("UPDATE events SET society_id = NULL WHERE id = :e AND society_id = :id", p);
		if (n == 0) throw ApiException.conflict(link ? "That event is already hosted by a society" : "That event isn't hosted by this society");
		return manage(me, id);
	}

	// ---- ambassadors ----

	public Map<String, Object> ambassador(User me) {
		Map<String, Object> out = new LinkedHashMap<>();
		String code = growth.ensureReferralCode(me);
		out.put("code", code);
		Map<String, Object> row = ambassadorRow(me.getId());
		if (row == null) {
			out.put("assigned", false);
			return out;
		}
		String campus = (String) row.get("campus");
		MapSqlParameterSource p = new MapSqlParameterSource("c", campus).addValue("u", me.getId()).addValue("code", code);
		out.put("assigned", true);
		out.put("campus", campus);
		out.put("status", row.get("status"));
		out.put("verifiedStudents", count("SELECT COUNT(*) FROM users WHERE campus_verified = true AND lower(campus) = lower(:c)", p));
		out.put("studentsReferred", count("SELECT COUNT(*) FROM users WHERE referred_by = :u AND campus_verified = true AND lower(campus) = lower(:c)", p));
		out.put("ordersViaLink", count("SELECT COUNT(*) FROM orders o JOIN events e ON e.id = o.event_id WHERE " + PAID
				+ " AND upper(o.referral_code) = upper(:code) AND lower(coalesce(e.campus,'')) = lower(:c)", p));
		out.put("societiesApproved", count("SELECT COUNT(*) FROM campus_societies WHERE status = 'approved' AND lower(campus) = lower(:c)", p));
		out.put("societiesPending", count("SELECT COUNT(*) FROM campus_societies WHERE status = 'pending' AND lower(campus) = lower(:c)", p));
		out.put("pending", db.queryForList("SELECT s.id, s.name, s.about, s.created_at AS \"createdAt\", s.endorsed_at IS NOT NULL AS endorsed "
				+ "FROM campus_societies s WHERE s.status = 'pending' AND lower(s.campus) = lower(:c) ORDER BY s.created_at", p));
		out.put("events", db.queryForList("SELECT e.id, e.title, e.slug, e.start_date_time AS \"startDateTime\", s.name AS society, "
				+ "(SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status <> 'cancelled') AS tickets "
				+ "FROM events e LEFT JOIN campus_societies s ON s.id = e.society_id "
				+ "WHERE e.status = 'published' AND e.end_date_time > NOW() AND (lower(coalesce(e.campus,'')) = lower(:c) OR lower(coalesce(s.campus,'')) = lower(:c)) "
				+ "ORDER BY e.start_date_time LIMIT 30", p));
		return out;
	}

	@Transactional
	public Map<String, Object> endorse(User me, UUID id) {
		Map<String, Object> row = ambassadorRow(me.getId());
		if (row == null || !"active".equals(row.get("status"))) throw ApiException.forbidden("You need an active campus assignment first");
		Map<String, Object> s = society(id);
		if (!String.valueOf(s.get("campus")).equalsIgnoreCase((String) row.get("campus"))) throw ApiException.forbidden("That society is on another campus");
		if (!"pending".equals(s.get("status"))) throw ApiException.conflict("Only societies waiting for review can be endorsed");
		db.update("UPDATE campus_societies SET endorsed_by = :u, endorsed_at = NOW() WHERE id = :id AND endorsed_at IS NULL",
				new MapSqlParameterSource("id", id).addValue("u", me.getId()));
		admin.audit(me, "society.endorse", "campus_society", id, Map.of("name", s.get("name")));
		return ambassador(me);
	}

	// ---- admins ----

	public Map<String, Object> adminList(String status) {
		admin.actor(StaffPermission.ORGANISER_REVIEW);
		String st = status == null || status.isBlank() ? "pending" : status;
		return Map.of("societies", db.queryForList("SELECT s.id, s.name, s.campus, s.about, s.status, s.reason, s.created_at AS \"createdAt\", "
				+ "s.endorsed_at IS NOT NULL AS endorsed, (SELECT COUNT(*) FROM society_members m WHERE m.society_id = s.id) AS members, "
				+ "trim(coalesce(u.first_name,'') || ' ' || coalesce(u.last_name,'')) AS lead "
				+ "FROM campus_societies s JOIN users u ON u.id = s.lead_id WHERE (:st = 'all' OR s.status = :st) ORDER BY s.created_at LIMIT 200",
				new MapSqlParameterSource("st", st)));
	}

	@Transactional
	public Map<String, Object> decide(UUID id, String action, Map<String, Object> body) {
		User me = admin.actor(StaffPermission.ORGANISER_REVIEW);
		Map<String, Object> s = society(id);
		String to = CampusRules.next((String) s.get("status"), action);
		String reason = CampusRules.needsReason(action) ? CampusRules.reason(str(body, "reason")) : null;
		int n = db.update("UPDATE campus_societies SET status = :to, reason = :r, decided_by = :me, decided_at = NOW() WHERE id = :id AND status = :from",
				new MapSqlParameterSource("to", to).addValue("r", reason).addValue("me", me.getId()).addValue("id", id).addValue("from", s.get("status")));
		if (n == 0) throw ApiException.conflict("Someone else changed this society. Refresh and try again.");
		Map<String, Object> detail = new LinkedHashMap<>(Map.of("from", s.get("status"), "to", to, "name", s.get("name")));
		if (reason != null) detail.put("reason", reason);
		admin.audit(me, "society." + action, "campus_society", id, detail);
		return adminList(String.valueOf(s.get("status")));
	}

	// ---- super admin ----

	public Map<String, Object> ambassadors() {
		admin.actor(StaffPermission.MANAGE_ADMINS);
		return Map.of("campuses", UniversityDirectory.names(), "ambassadors", db.queryForList(
				"SELECT u.id, trim(coalesce(u.first_name,'') || ' ' || coalesce(u.last_name,'')) AS name, u.phone, a.campus, coalesce(a.status,'unassigned') AS status, "
						+ "(SELECT COUNT(*) FROM users r WHERE r.referred_by = u.id AND r.campus_verified = true AND lower(r.campus) = lower(a.campus)) AS \"studentsReferred\" "
						+ "FROM users u LEFT JOIN campus_ambassadors a ON a.user_id = u.id "
						+ "WHERE (',' || u.roles || ',') LIKE '%,ambassador,%' OR a.user_id IS NOT NULL ORDER BY a.campus NULLS FIRST, u.first_name",
				new MapSqlParameterSource()));
	}

	@Transactional
	public Map<String, Object> assign(UUID userId, Map<String, Object> body) {
		User me = admin.actor(StaffPermission.MANAGE_ADMINS);
		Long has = db.queryForObject("SELECT COUNT(*) FROM users WHERE id = :u AND (',' || roles || ',') LIKE '%,ambassador,%'",
				new MapSqlParameterSource("u", userId), Long.class);
		if (has == null || has == 0) throw ApiException.bad("Grant the ambassador role on the Roles page first");
		String campus = CampusRules.campus(str(body, "campus"));
		String status = body != null && body.get("status") != null ? CampusRules.ambassadorStatus(str(body, "status")) : "active";
		db.update("INSERT INTO campus_ambassadors (user_id, campus, status, assigned_by) VALUES (:u, :c, :s, :me) "
				+ "ON CONFLICT (user_id) DO UPDATE SET campus = :c, status = :s, assigned_by = :me, updated_at = NOW()",
				new MapSqlParameterSource("u", userId).addValue("c", campus).addValue("s", status).addValue("me", me.getId()));
		admin.audit(me, "ambassador.assign", "user", userId, Map.of("campus", campus, "status", status));
		return ambassadors();
	}

	// ---- helpers ----

	private Map<String, Object> society(UUID id) {
		try {
			return db.queryForMap("SELECT * FROM campus_societies WHERE id = :id", new MapSqlParameterSource("id", id));
		} catch (EmptyResultDataAccessException e) {
			throw ApiException.notFound("Society not found");
		}
	}

	/** The lead names helpers. Admins must already be members and can manage the profile and host events, never appoint. */
	@Transactional
	public Map<String, Object> setAdmin(User me, UUID id, UUID userId, boolean admin) {
		Map<String, Object> s = leadOnly(me, id);
		if (userId.equals(s.get("lead_id"))) throw ApiException.conflict("The lead is already in charge");
		MapSqlParameterSource p = new MapSqlParameterSource("id", id).addValue("u", userId).addValue("r", admin ? "admin" : "member");
		int n = db.update("UPDATE society_members SET role = :r WHERE society_id = :id AND user_id = :u AND role <> 'lead'", p);
		if (n == 0) throw ApiException.notFound("They need to join the society first");
		return manage(me, id);
	}

	/** Members stay anonymous to the lead, so an admin is named by the email they gave the lead, and must already be a member. */
	public Map<String, Object> addAdminByEmail(User me, UUID id, String email) {
		leadOnly(me, id);
		List<UUID> ids = db.queryForList("SELECT u.id FROM users u JOIN society_members m ON m.user_id = u.id AND m.society_id = :id WHERE lower(u.email) = lower(:e)",
				new MapSqlParameterSource("id", id).addValue("e", email.trim()), UUID.class);
		if (ids.isEmpty()) throw ApiException.notFound("No member with that email. Ask them to join the society first.");
		return setAdmin(me, id, ids.get(0), true);
	}

	public Map<String, Object> updateProfile(User me, UUID id, Map<String, Object> body) {
		managerOnly(me, id);
		Map<String, Object> clean = SocietyProfile.clean(body);
		MapSqlParameterSource p = new MapSqlParameterSource(clean).addValue("id", id);
		db.update("UPDATE campus_societies SET about = COALESCE(:about, about), kind = :kind, logo_url = :logo, whatsapp_url = :whatsapp, "
				+ "instagram = :instagram, website = :website WHERE id = :id", p);
		return manage(me, id);
	}

	private Map<String, Object> managerOnly(User me, UUID id) {
		Map<String, Object> s = society(id);
		String role = me.getId().equals(s.get("lead_id")) ? "lead" : db.queryForList("SELECT role FROM society_members WHERE society_id = :id AND user_id = :u",
				new MapSqlParameterSource("id", id).addValue("u", me.getId()), String.class).stream().findFirst().orElse(null);
		if (!SocietyProfile.canManage(role)) throw ApiException.forbidden("Only the society lead or its admins can manage it");
		return s;
	}

	private Map<String, Object> leadOnly(User me, UUID id) {
		Map<String, Object> s = society(id);
		if (!me.getId().equals(s.get("lead_id"))) throw ApiException.forbidden("Only the society lead can manage it");
		return s;
	}

	private Map<String, Object> ambassadorRow(UUID userId) {
		List<Map<String, Object>> r = db.queryForList("SELECT * FROM campus_ambassadors WHERE user_id = :u", new MapSqlParameterSource("u", userId));
		return r.isEmpty() ? null : r.get(0);
	}

	private long count(String sql, MapSqlParameterSource p) {
		Long n = db.queryForObject(sql, p, Long.class);
		return n == null ? 0 : n;
	}

	private static String str(Map<String, Object> body, String k) {
		return body == null || body.get(k) == null ? null : body.get(k).toString();
	}
}

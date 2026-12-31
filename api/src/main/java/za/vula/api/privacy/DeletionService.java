package za.vula.api.privacy;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.admin.AdminService;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;
import za.vula.api.security.StaffPermission;

/**
 * "Delete my account and data" (POPIA s24). The user asks; a super admin processes it.
 * Processing anonymises the person everywhere. Orders, payments, payouts and audit rows stay (tax and FICA
 * retention) but now point at a nameless, disabled account.
 */
@Service
public class DeletionService {
	private final NamedParameterJdbcTemplate db;
	private final AdminService admin;

	public DeletionService(NamedParameterJdbcTemplate db, AdminService admin) {
		this.db = db;
		this.admin = admin;
	}

	private static MapSqlParameterSource p(String k, Object v) {
		return new MapSqlParameterSource(k, v);
	}

	public Map<String, Object> mine(UUID userId) {
		List<Map<String, Object>> rows = db.queryForList("SELECT id, status, requested_at, processed_at, note FROM data_deletion_requests "
				+ "WHERE user_id = :u ORDER BY requested_at DESC LIMIT 1", p("u", userId));
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("request", rows.isEmpty() ? null : view(rows.get(0)));
		out.put("blockers", blockers(userId));
		return out;
	}

	@Transactional
	public Map<String, Object> request(UUID userId, String reason) {
		Integer pending = db.queryForObject("SELECT COUNT(*) FROM data_deletion_requests WHERE user_id = :u AND status = 'pending'",
				p("u", userId), Integer.class);
		if (pending != null && pending > 0) {
			throw ApiException.conflict("Your deletion request is already with us");
		}
		String r = reason == null ? null : reason.trim();
		if (r != null && r.length() > 500) {
			r = r.substring(0, 500);
		}
		db.update("INSERT INTO data_deletion_requests (id, user_id, reason) VALUES (:id, :u, :r)",
				p("id", UUID.randomUUID()).addValue("u", userId).addValue("r", r));
		return mine(userId);
	}

	@Transactional
	public Map<String, Object> withdraw(UUID userId) {
		int n = db.update("UPDATE data_deletion_requests SET status = 'withdrawn', processed_at = NOW() WHERE user_id = :u AND status = 'pending'",
				p("u", userId));
		if (n == 0) {
			throw ApiException.notFound("No open deletion request");
		}
		return mine(userId);
	}

	List<String> blockers(UUID userId) {
		long tickets = count("SELECT COUNT(*) FROM tickets t JOIN events e ON e.id = t.event_id WHERE t.user_id = :u "
				+ "AND t.status = 'valid' AND e.end_date_time > NOW()", userId);
		long payouts = count("SELECT COUNT(*) FROM payouts p JOIN organizers o ON o.id = p.organizer_id WHERE o.user_id = :u "
				+ "AND p.status NOT IN ('paid','cancelled','rejected')", userId);
		long events = count("SELECT COUNT(*) FROM events e JOIN organizers o ON o.id = e.organizer_id WHERE o.user_id = :u "
				+ "AND e.status = 'published' AND e.end_date_time > NOW()", userId);
		return DeletionRules.blockers(tickets, payouts, events);
	}

	private long count(String sql, UUID userId) {
		Long n = db.queryForObject(sql, p("u", userId), Long.class);
		return n == null ? 0 : n;
	}

	// ---------- Super admin ----------

	public Map<String, Object> queue() {
		admin.actor(StaffPermission.DATA_DELETION);
		List<Map<String, Object>> rows = db.queryForList("SELECT r.id, r.user_id, r.reason, r.status, r.requested_at, r.processed_at, r.note, "
				+ "u.first_name, u.phone, u.roles FROM data_deletion_requests r JOIN users u ON u.id = r.user_id "
				+ "ORDER BY (r.status = 'pending') DESC, r.requested_at DESC LIMIT 200", new MapSqlParameterSource());
		List<Map<String, Object>> out = rows.stream().map(r -> {
			Map<String, Object> m = view(r);
			m.put("userId", r.get("user_id"));
			m.put("reason", r.get("reason"));
			m.put("firstName", r.get("first_name"));
			m.put("phone", r.get("phone") == null ? "" : za.vula.api.common.PhoneMask.mask(r.get("phone").toString()));
			m.put("roles", r.get("roles"));
			if ("pending".equals(r.get("status"))) {
				m.put("blockers", blockers((UUID) r.get("user_id")));
			}
			return m;
		}).toList();
		long pending = out.stream().filter(m -> "pending".equals(m.get("status"))).count();
		return Map.of("requests", out, "pending", pending);
	}

	@Transactional
	public Map<String, Object> decide(UUID requestId, String action, String note) {
		User me = admin.actor(StaffPermission.DATA_DELETION);
		List<Map<String, Object>> rows = db.queryForList("SELECT user_id, status FROM data_deletion_requests WHERE id = :id FOR UPDATE",
				p("id", requestId));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Request not found");
		}
		if (!"pending".equals(rows.get(0).get("status"))) {
			throw ApiException.conflict("This request was already handled");
		}
		UUID userId = (UUID) rows.get(0).get("user_id");
		if (userId.equals(me.getId())) {
			throw ApiException.forbidden("Another super admin must process your own request");
		}
		String a = action == null ? "" : action.toLowerCase();
		if ("reject".equals(a)) {
			if (note == null || note.isBlank()) {
				throw ApiException.bad("Say why, so we can tell the person");
			}
			db.update("UPDATE data_deletion_requests SET status = 'rejected', processed_at = NOW(), processed_by = :me, note = :n WHERE id = :id",
					p("id", requestId).addValue("me", me.getId()).addValue("n", note.trim()));
			admin.audit(me, "privacy.deletion.reject", "user", userId, Map.of("requestId", requestId.toString()));
			return Map.of("status", "rejected");
		}
		if (!"process".equals(a)) {
			throw ApiException.bad("Action must be process or reject");
		}
		List<String> blockers = blockers(userId);
		if (!blockers.isEmpty()) {
			throw ApiException.conflict("Not yet: " + String.join("; ", blockers));
		}
		anonymise(userId);
		db.update("UPDATE data_deletion_requests SET status = 'processed', processed_at = NOW(), processed_by = :me, reason = NULL, note = :n WHERE id = :id",
				p("id", requestId).addValue("me", me.getId()).addValue("n", note == null ? null : note.trim()));
		admin.audit(me, "privacy.deletion.process", "user", userId, Map.of("requestId", requestId.toString()));
		return Map.of("status", "processed");
	}

	/** Remove what identifies the person; keep rows that tax, FICA and fraud checks still need, unnamed. */
	void anonymise(UUID userId) {
		MapSqlParameterSource u = p("u", userId).addValue("ph", DeletionRules.placeholderPhone(userId));
		db.update("UPDATE users SET first_name = 'Deleted', last_name = 'user', phone = :ph, email = NULL, province = NULL, "
				+ "id_number_enc = NULL, id_number_hint = NULL, passcode_hash = NULL, campus = NULL, campus_email = NULL, "
				+ "campus_verified = FALSE, city = NULL, affiliations = NULL, whatsapp_opt_in = FALSE, city_notices = FALSE, "
				+ "role = 'buyer', roles = 'buyer', is_active = FALSE, updated_at = NOW() WHERE id = :u", u);
		for (String sql : List.of(
				"DELETE FROM refresh_tokens WHERE user_id = :u",
				"DELETE FROM organizer_follows WHERE user_id = :u",
				"DELETE FROM profile_follows WHERE user_id = :u",
				"DELETE FROM follow_settings WHERE user_id = :u",
				"DELETE FROM follow_alerts WHERE user_id = :u",
				"DELETE FROM wall_reports WHERE user_id = :u",
				"DELETE FROM event_interests WHERE user_id = :u",
				"DELETE FROM waitlist WHERE user_id = :u",
				"DELETE FROM campus_codes WHERE user_id = :u",
				"DELETE FROM society_members WHERE user_id = :u",
				"DELETE FROM campus_ambassadors WHERE user_id = :u",
				"DELETE FROM drop_queue_entries WHERE user_id = :u",
				"DELETE FROM role_requests WHERE user_id = :u",
				"DELETE FROM memory_posts WHERE user_id = :u",
				"DELETE FROM notification_logs WHERE user_id = :u",
				"DELETE FROM nearby_alert_sent WHERE user_id = :u",
				"DELETE FROM nearby_alert_digests WHERE user_id = :u",
				"DELETE FROM nearby_alert_prefs WHERE user_id = :u",
				"DELETE FROM push_tokens WHERE user_id = :u",
				"DELETE FROM push_subscriptions WHERE user_id = :u",
				"UPDATE staff SET phone = :ph, pin_hash = '', is_active = FALSE WHERE user_id = :u",
				"UPDATE crew_members SET status = 'removed', bio = NULL, headline = NULL, company_name = NULL, psira_number = NULL, "
						+ "area = NULL, base_lat = NULL, base_lng = NULL WHERE user_id = :u",
				"UPDATE service_vendors SET business_name = 'Removed vendor', about = NULL, website = NULL, vat_number = NULL WHERE user_id = :u",
				"UPDATE affiliates SET status = 'closed', bank_account_enc = NULL, bank_account_holder = NULL, bank_account_last4 = NULL, "
						+ "bank_branch_code = NULL, bank_name = NULL WHERE user_id = :u",
				"UPDATE organizers SET status = 'closed', contact_email = NULL, bank_account_enc = NULL, bank_account_holder = NULL, "
						+ "bank_account_last4 = NULL, bank_branch_code = NULL WHERE user_id = :u")) {
			tryUpdate(sql, u);
		}
	}

	/** Some tables only exist after later migrations; a missing one must not stop the rest. */
	private void tryUpdate(String sql, MapSqlParameterSource u) {
		db.getJdbcTemplate().execute("SAVEPOINT anon_step");
		try {
			db.update(sql, u);
			db.getJdbcTemplate().execute("RELEASE SAVEPOINT anon_step");
		} catch (org.springframework.dao.DataAccessException e) {
			db.getJdbcTemplate().execute("ROLLBACK TO SAVEPOINT anon_step");
		}
	}

	private static Map<String, Object> view(Map<String, Object> r) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", r.get("id"));
		m.put("status", r.get("status"));
		m.put("requestedAt", r.get("requested_at"));
		m.put("processedAt", r.get("processed_at"));
		m.put("note", r.get("note"));
		return m;
	}
}

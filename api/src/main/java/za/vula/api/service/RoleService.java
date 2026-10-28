package za.vula.api.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.common.Util;
import za.vula.api.domain.User;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;
import za.vula.api.security.RoleGrants;

/**
 * Granting and revoking roles. Everyone has buyer. Every other role is granted or revoked only by a
 * super admin (checked against the token AND the database), and every change goes to audit_trail.
 */
@Service
public class RoleService {
	private final UserRepo users;
	private final NamedParameterJdbcTemplate db;
	private final ObjectMapper mapper = new ObjectMapper();

	public RoleService(UserRepo users, NamedParameterJdbcTemplate db) {
		this.users = users;
		this.db = db;
	}

	/** A user asks for a role. Buyer needs no request; staff gate roles come from event staff codes. */
	@Transactional
	public Map<String, Object> request(User user, String role, String note) {
		String r = RoleGrants.requestable(role);
		if (user.grantedRoles().contains(r)) {
			return Map.of("status", "granted", "role", r);
		}
		Integer open = db.queryForObject("SELECT COUNT(*) FROM role_requests WHERE user_id = :u AND role = :r AND status = 'pending'",
				new MapSqlParameterSource().addValue("u", user.getId()).addValue("r", r), Integer.class);
		if (open == null || open == 0) {
			db.update("INSERT INTO role_requests (user_id, role, note) VALUES (:u, :r, :n)",
					new MapSqlParameterSource().addValue("u", user.getId()).addValue("r", r)
							.addValue("n", note == null ? null : note.substring(0, Math.min(note.length(), 300))));
			audit(user, "role.request", user.getId(), Map.of("role", r));
		}
		return Map.of("status", "pending", "role", r);
	}

	public List<Map<String, Object>> myRequests(User user) {
		return db.queryForList("SELECT id, role, status, created_at AS \"createdAt\", decided_at AS \"decidedAt\" "
				+ "FROM role_requests WHERE user_id = :u ORDER BY created_at DESC LIMIT 20",
				new MapSqlParameterSource("u", user.getId()));
	}

	public List<Map<String, Object>> pending() {
		superAdmin();
		return db.queryForList("SELECT r.id, r.role, r.note, r.created_at AS \"createdAt\", u.id AS \"userId\", u.phone, "
				+ "u.first_name AS \"firstName\", u.last_name AS \"lastName\", u.roles "
				+ "FROM role_requests r JOIN users u ON u.id = r.user_id WHERE r.status = 'pending' ORDER BY r.created_at",
				Map.of());
	}

	/** Look a person up by phone to see and change their roles. */
	public Map<String, Object> lookup(String rawPhone) {
		superAdmin();
		User u = users.findByPhone(Util.normalizePhone(rawPhone))
				.orElseThrow(() -> ApiException.notFound("No Azantix account for that number"));
		return view(u);
	}

	@Transactional
	public Map<String, Object> decide(UUID requestId, boolean approve, String note) {
		User me = superAdmin();
		Map<String, Object> row = db.queryForList("SELECT user_id, role, status FROM role_requests WHERE id = :id",
				new MapSqlParameterSource("id", requestId)).stream().findFirst()
				.orElseThrow(() -> ApiException.notFound("Request not found"));
		UUID userId = (UUID) row.get("user_id");
		String role = row.get("role").toString();
		if (za.vula.api.applications.ApplicationRules.roleRequest(String.valueOf(row.get("status")), approve)
				== za.vula.api.applications.ApplicationRules.Decision.ALREADY_DONE) {
			// Double click or retry: make sure the outcome holds, then report success.
			return approve ? grant(me, userId, role, "request " + requestId) : view(users.findById(userId).orElseThrow());
		}
		if (!approve) {
			note = za.vula.api.applications.ApplicationRules.declineReason(note);
		}
		db.update("UPDATE role_requests SET status = :s, decided_by = :me, decision_note = :n, decided_at = NOW() WHERE id = :id",
				new MapSqlParameterSource().addValue("s", approve ? "approved" : "declined").addValue("me", me.getId())
						.addValue("n", note).addValue("id", requestId));
		if (approve) {
			return grant(me, userId, role, "request " + requestId);
		}
		audit(me, "role.decline", userId, Map.of("role", role, "request", requestId.toString()));
		return view(users.findById(userId).orElseThrow());
	}

	@Transactional
	public Map<String, Object> grant(UUID userId, String role) {
		return grant(superAdmin(), userId, role, "direct");
	}

	@Transactional
	public Map<String, Object> revoke(UUID userId, String role) {
		User me = superAdmin();
		String r = RoleGrants.requestable(role);
		User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User not found"));
		if (me.getId().equals(userId) && AccessPolicy.SUPER_ADMIN.equals(r)) {
			throw ApiException.bad("You cannot remove your own super admin role");
		}
		if (AccessPolicy.SUPER_ADMIN.equals(r)) {
			Integer supers = db.queryForObject("SELECT COUNT(*) FROM users WHERE (',' || roles || ',') LIKE '%,super_admin,%' AND is_active = true",
					Map.of(), Integer.class);
			if (supers != null && supers <= 1) throw ApiException.bad("Keep at least one super admin");
		}
		String before = u.getRoles();
		u.revokeRole(r);
		users.save(u);
		audit(me, "role.revoke", u.getId(), Map.of("role", r, "before", before, "after", u.getRoles()));
		return view(u);
	}

	private Map<String, Object> grant(User me, UUID userId, String role, String source) {
		String r = RoleGrants.requestable(role);
		User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User not found"));
		String before = u.getRoles();
		u.grantRole(r);
		users.save(u);
		db.update("UPDATE role_requests SET status = 'approved', decided_by = :me, decided_at = NOW() "
				+ "WHERE user_id = :u AND role = :r AND status = 'pending'",
				new MapSqlParameterSource().addValue("me", me.getId()).addValue("u", userId).addValue("r", r));
		if ("organizer".equals(r)) {
			// One approval is enough: the business review moves with the role.
			db.update("UPDATE organizers SET status = 'approved', rejection_reason = NULL, approved_at = COALESCE(approved_at, NOW()), "
					+ "updated_at = NOW() WHERE user_id = :u AND status = 'pending_review'", new MapSqlParameterSource("u", userId));
		}
		audit(me, "role.grant", u.getId(), Map.of("role", r, "before", before, "after", u.getRoles(), "source", source));
		return view(u);
	}

	public Map<String, Object> view(User u) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", u.getId());
		m.put("phone", u.getPhone());
		m.put("name", u.displayName());
		m.put("roles", u.grantedRoles());
		m.put("activeRole", u.getRole());
		m.put("grantable", RoleGrants.GRANTABLE);
		return m;
	}

	/** Re-checks super admin against the database, not just the token. */
	private User superAdmin() {
		AuthUser au = AuthUser.current();
		AccessPolicy.requireSuperAdmin(au);
		User me = users.findById(au.id()).orElseThrow(() -> ApiException.forbidden("Super admin only"));
		if (!me.isActive() || !me.grantedRoles().contains(AccessPolicy.SUPER_ADMIN)) {
			throw ApiException.forbidden("Super admin only");
		}
		return me;
	}

	private void audit(User actor, String action, UUID entityId, Map<String, Object> detail) {
		Map<String, Object> d = new LinkedHashMap<>();
		d.put("actorPhone", actor.getPhone());
		d.put("actorRole", actor.getRole());
		d.putAll(detail);
		String json;
		try {
			json = mapper.writeValueAsString(d);
		} catch (Exception e) {
			json = "{}";
		}
		db.update("INSERT INTO audit_trail (user_id, action, entity_type, entity_id, detail) VALUES (:a, :act, 'user', :e, CAST(:d AS JSONB))",
				new MapSqlParameterSource().addValue("a", actor.getId()).addValue("act", action).addValue("e", entityId).addValue("d", json));
	}
}

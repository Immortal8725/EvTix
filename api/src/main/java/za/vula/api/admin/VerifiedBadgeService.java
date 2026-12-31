package za.vula.api.admin;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;
import za.vula.api.security.StaffPermission;

/**
 * Admin-controlled Verified badges (V85) for shops (Restaurants &amp; Lounges, Shops, Services, Churches)
 * and organisers. Only an admin or super admin can switch a badge on or off; every change is audited.
 */
@Service
public class VerifiedBadgeService {
	private final NamedParameterJdbcTemplate db;
	private final AdminService admin;

	public VerifiedBadgeService(NamedParameterJdbcTemplate db, AdminService admin) {
		this.db = db;
		this.admin = admin;
	}

	/** Reads { verified: true|false } (also accepts isVerified). Missing or non-boolean values are rejected. */
	public static boolean readVerified(Map<String, Object> body) {
		Object v = body == null ? null : (body.containsKey("verified") ? body.get("verified") : body.get("isVerified"));
		if (v instanceof Boolean b) return b;
		if (v instanceof String s && ("true".equalsIgnoreCase(s.trim()) || "false".equalsIgnoreCase(s.trim()))) {
			return Boolean.parseBoolean(s.trim());
		}
		throw ApiException.bad("Send { \"verified\": true } or { \"verified\": false }.");
	}

	/** Shops and organisers with their badge state, for the admin Verified badges page. */
	public Map<String, Object> list(String q) {
		admin.actor(StaffPermission.EVENT_REVIEW);
		String like = q == null || q.isBlank() ? null : "%" + q.trim().toLowerCase() + "%";
		MapSqlParameterSource p = new MapSqlParameterSource("q", like);
		List<Map<String, Object>> shops = db.query("""
				SELECT s.id, s.name, s.slug, s.shop_type, s.sector, s.city, s.active, s.is_verified, s.verified_at
				FROM shops s
				WHERE (CAST(:q AS text) IS NULL OR lower(s.name) LIKE :q OR lower(s.city) LIKE :q)
				ORDER BY s.is_verified DESC, lower(s.name)
				LIMIT 300
				""", p, (rs, i) -> {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("id", rs.getObject("id", UUID.class).toString());
			m.put("name", rs.getString("name"));
			m.put("slug", rs.getString("slug"));
			m.put("shopType", rs.getString("shop_type"));
			m.put("sector", rs.getString("sector"));
			m.put("city", rs.getString("city"));
			m.put("active", rs.getBoolean("active"));
			m.put("isVerified", rs.getBoolean("is_verified"));
			m.put("verifiedAt", rs.getObject("verified_at", java.time.OffsetDateTime.class));
			return m;
		});
		List<Map<String, Object>> organisers = db.query("""
				SELECT o.id, o.business_name, o.slug, o.status, o.is_verified, o.verified_at
				FROM organizers o
				WHERE (CAST(:q AS text) IS NULL OR lower(o.business_name) LIKE :q)
				ORDER BY o.is_verified DESC, lower(o.business_name)
				LIMIT 300
				""", p, (rs, i) -> {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("id", rs.getObject("id", UUID.class).toString());
			m.put("name", rs.getString("business_name"));
			m.put("slug", rs.getString("slug"));
			m.put("status", rs.getString("status"));
			m.put("isVerified", rs.getBoolean("is_verified"));
			m.put("verifiedAt", rs.getObject("verified_at", java.time.OffsetDateTime.class));
			return m;
		});
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("shops", shops);
		out.put("organisers", organisers);
		return out;
	}

	@Transactional
	public Map<String, Object> setShopVerified(UUID id, boolean verified) {
		User me = admin.actor(StaffPermission.EVENT_REVIEW);
		int n = db.update("""
				UPDATE shops SET is_verified = :v,
				  verified_at = CASE WHEN :v THEN COALESCE(verified_at, NOW()) ELSE NULL END,
				  updated_at = NOW()
				WHERE id = :id
				""", new MapSqlParameterSource("id", id).addValue("v", verified));
		if (n == 0) throw ApiException.notFound("Shop not found.");
		admin.audit(me, verified ? "shop.verify" : "shop.unverify", "shop", id, Map.of("verified", verified));
		return shopState(id);
	}

	@Transactional
	public Map<String, Object> setOrganizerVerified(UUID id, boolean verified) {
		User me = admin.actor(StaffPermission.EVENT_REVIEW);
		int n = db.update("""
				UPDATE organizers SET is_verified = :v,
				  verified_at = CASE WHEN :v THEN COALESCE(verified_at, NOW()) ELSE NULL END,
				  updated_at = NOW()
				WHERE id = :id
				""", new MapSqlParameterSource("id", id).addValue("v", verified));
		if (n == 0) throw ApiException.notFound("Organiser not found.");
		admin.audit(me, verified ? "organiser.verify" : "organiser.unverify", "organizer", id, Map.of("verified", verified));
		return organizerState(id);
	}

	public Map<String, Object> shopState(UUID id) {
		List<Map<String, Object>> rows = db.query("SELECT id, name, slug, is_verified, verified_at FROM shops WHERE id = :id",
				Map.of("id", id), (rs, i) -> {
					Map<String, Object> m = new LinkedHashMap<>();
					m.put("id", rs.getObject("id", UUID.class).toString());
					m.put("name", rs.getString("name"));
					m.put("slug", rs.getString("slug"));
					m.put("isVerified", rs.getBoolean("is_verified"));
					m.put("verifiedAt", rs.getObject("verified_at", java.time.OffsetDateTime.class));
					return m;
				});
		if (rows.isEmpty()) throw ApiException.notFound("Shop not found.");
		return rows.get(0);
	}

	public Map<String, Object> organizerState(UUID id) {
		List<Map<String, Object>> rows = db.query("SELECT id, business_name, slug, is_verified, verified_at FROM organizers WHERE id = :id",
				Map.of("id", id), (rs, i) -> {
					Map<String, Object> m = new LinkedHashMap<>();
					m.put("id", rs.getObject("id", UUID.class).toString());
					m.put("name", rs.getString("business_name"));
					m.put("slug", rs.getString("slug"));
					m.put("isVerified", rs.getBoolean("is_verified"));
					m.put("verifiedAt", rs.getObject("verified_at", java.time.OffsetDateTime.class));
					return m;
				});
		if (rows.isEmpty()) throw ApiException.notFound("Organiser not found.");
		return rows.get(0);
	}
}

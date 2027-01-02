package za.vula.api.shop;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.security.AuthUser;
import za.vula.api.shop.FeedRankingRules.Candidate;
import za.vula.api.shop.FeedRankingRules.Mode;
import za.vula.api.shop.FeedRankingRules.Scored;
import za.vula.api.shop.FeedRankingRules.Viewer;

/** For You (ranked, geo-aware) and Following (chronological) feeds, negative feedback and interaction logging. */
@Service
public class FeedRankingService {
	private static final int CANDIDATE_POOL = 300;

	private final NamedParameterJdbcTemplate db;

	public FeedRankingService(NamedParameterJdbcTemplate db) {
		this.db = db;
	}

	public record FeedbackRequest(String action) {}

	public record InteractionRequest(String targetType, String targetId, String action, String city, String visitorKey) {}

	private static String viewerKey(UUID viewerId) {
		return viewerId == null ? null : viewerId.toString();
	}

	private Set<String> idSet(String sql, UUID viewerId) {
		Set<String> out = new HashSet<>();
		if (viewerId == null) {
			return out;
		}
		db.query(sql, Map.of("viewer", viewerId), rs -> {
			Object v = rs.getObject(1);
			if (v != null) {
				out.add(v.toString());
			}
		});
		return out;
	}

	public int followingCount(UUID viewerId) {
		if (viewerId == null) {
			return 0;
		}
		Integer n = db.queryForObject(
				"SELECT COUNT(*) FROM user_follows WHERE follower_id = :viewer AND status = 'ACCEPTED'",
				Map.of("viewer", viewerId),
				Integer.class);
		return n == null ? 0 : n;
	}

	private Set<String> preferences(UUID viewerId, String kind) {
		Set<String> out = new HashSet<>();
		if (viewerId == null) {
			return out;
		}
		db.query(
				"SELECT target_value FROM user_feed_preferences WHERE user_id = :viewer AND kind = :kind",
				Map.of("viewer", viewerId, "kind", kind),
				rs -> {
					out.add(rs.getString(1));
				});
		return out;
	}

	/** City from the query, otherwise the city the signed-in viewer posts from most recently, otherwise their province. */
	String resolveCity(UUID viewerId, String cityParam) {
		if (cityParam != null && !cityParam.isBlank()) {
			return cityParam.trim();
		}
		if (viewerId == null) {
			return null;
		}
		List<String> recent = db.query(
				"SELECT city FROM social_posts WHERE author_user_id = :viewer AND city <> '' ORDER BY created_at DESC LIMIT 1",
				Map.of("viewer", viewerId),
				(rs, i) -> rs.getString(1));
		if (!recent.isEmpty() && recent.get(0) != null && !recent.get(0).isBlank()) {
			return recent.get(0).trim();
		}
		List<String> province = db.query(
				"SELECT province FROM users WHERE id = :viewer",
				Map.of("viewer", viewerId),
				(rs, i) -> rs.getString(1));
		if (!province.isEmpty() && province.get(0) != null && !province.get(0).isBlank()) {
			return province.get(0).trim();
		}
		return null;
	}

	private static Instant instant(Object v) {
		if (v instanceof OffsetDateTime odt) {
			return odt.toInstant();
		}
		if (v instanceof Timestamp ts) {
			return ts.toInstant();
		}
		if (v instanceof Instant i) {
			return i;
		}
		if (v instanceof java.time.LocalDateTime ldt) {
			return ldt.toInstant(java.time.ZoneOffset.UTC);
		}
		return null;
	}

	public Map<String, Object> feed(UUID viewerId, String modeParam, String cityParam, String roleParam, Integer limitParam) {
		return feed(viewerId, modeParam, cityParam, roleParam, limitParam, false);
	}

	public Map<String, Object> feed(UUID viewerId, String modeParam, String cityParam, String roleParam, Integer limitParam, boolean all) {
		return feed(viewerId, modeParam, cityParam, roleParam, limitParam, all, null, null, null, null);
	}

	public Map<String, Object> feed(UUID viewerId, String modeParam, String cityParam, String roleParam, Integer limitParam, boolean all,
			String scopeParam, Double latParam, Double lngParam, Double radiusKmParam) {
		boolean localOnly = "local".equalsIgnoreCase(scopeParam);
		String resolvedScopeCity = resolveCity(viewerId, cityParam);
		Double cLat = latParam, cLng = lngParam;
		if (localOnly && !za.vula.api.common.GeoRadius.validPoint(cLat, cLng)) {
			double[] fallback = za.vula.api.campus.CityCentroids.lookup(resolvedScopeCity);
			if (fallback != null) {
				cLat = fallback[0];
				cLng = fallback[1];
			}
		}
		boolean applyGeoFilter = localOnly && za.vula.api.common.GeoRadius.validPoint(cLat, cLng);
		double filterKm = applyGeoFilter ? za.vula.api.common.GeoRadius.clampKm(radiusKmParam == null ? 40.0 : radiusKmParam) : 0;
		Mode mode = FeedRankingRules.parseMode(modeParam);
		int limit = all ? Integer.MAX_VALUE : FeedRankingRules.clampLimit(limitParam);
		int followingCount = followingCount(viewerId);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("mode", FeedRankingRules.modeName(mode));
		out.put("followingCount", followingCount);
		out.put("scope", localOnly ? "local" : "everywhere");
		if (applyGeoFilter) out.put("radiusKm", filterKm);

		if (mode == Mode.FOLLOWING) {
			List<Map<String, Object>> posts = new ArrayList<>();
			if (viewerId != null) {
				Set<String> hidden = preferences(viewerId, FeedRankingRules.HIDE_POST);
				Set<String> muted = preferences(viewerId, FeedRankingRules.MUTE_AUTHOR);
				StringBuilder sql = new StringBuilder(SocialPostService.POST_SELECT_BASE)
						.append(PostAudience.FILTER).append(" AND (p.author_user_id = :viewer OR p.author_user_id IN (")
						.append("SELECT uf.following_id FROM user_follows uf WHERE uf.follower_id = :viewer AND uf.status = 'ACCEPTED'))");
				MapSqlParameterSource params = new MapSqlParameterSource("viewer", viewerId)
						.addValue("viewerId", viewerKey(viewerId));
				if (roleParam != null && !roleParam.isBlank() && !"ALL".equalsIgnoreCase(roleParam.trim())) {
					String norm = roleParam.trim().toUpperCase(Locale.ROOT);
					if (ShopRules.ROLE_BADGES.contains(norm)) {
						sql.append(" AND p.author_role_badge = :role");
						params.addValue("role", norm);
					}
				}
				sql.append(" ORDER BY p.created_at DESC");
				if (!all) sql.append(" LIMIT 120");
				for (Map<String, Object> p : db.query(sql.toString(), params, (rs, i) -> SocialPostService.mapPostRow(rs))) {
					if (hidden.contains(String.valueOf(p.get("id"))) || muted.contains(String.valueOf(p.get("authorUserId")))) {
						continue;
					}
					if (applyGeoFilter && !SocialPostLocationRules.withinRadius(
							p.get("city") == null ? null : String.valueOf(p.get("city")), cLat, cLng, filterKm, resolvedScopeCity)) {
						continue;
					}
					p.put("rankingReason", viewerId.toString().equals(p.get("authorUserId")) ? null : "Following");
					posts.add(p);
					if (posts.size() >= limit) {
						break;
					}
				}
			}
			out.put("total", posts.size());
			out.put("posts", posts);
			return out;
		}

		String city = resolveCity(viewerId, cityParam);
		StringBuilder sql = new StringBuilder(SocialPostService.POST_SELECT_BASE).append(" WHERE 1 = 1").append(PostAudience.FILTER);
		MapSqlParameterSource params = new MapSqlParameterSource("viewerId", viewerKey(viewerId));
		if (roleParam != null && !roleParam.isBlank() && !"ALL".equalsIgnoreCase(roleParam.trim())) {
			String norm = roleParam.trim().toUpperCase(Locale.ROOT);
			if (ShopRules.ROLE_BADGES.contains(norm)) {
				sql.append(" AND p.author_role_badge = :role");
				params.addValue("role", norm);
			}
		}
		sql.append(" ORDER BY p.created_at DESC");
		if (!all) sql.append(" LIMIT ").append(CANDIDATE_POOL);
		List<Map<String, Object>> rows = db.query(sql.toString(), params, (rs, i) -> SocialPostService.mapPostRow(rs));
		if (applyGeoFilter) {
			final double fLat = cLat, fLng = cLng, fKm = filterKm;
			rows = rows.stream()
					.filter(p -> SocialPostLocationRules.withinRadius(
							p.get("city") == null ? null : String.valueOf(p.get("city")), fLat, fLng, fKm, resolvedScopeCity))
					.toList();
		}

		Map<String, Integer> opens = new HashMap<>();
		if (!rows.isEmpty()) {
			db.query("""
					SELECT target_id, COUNT(*) AS n FROM feed_interactions
					WHERE target_type = 'POST' AND action IN ('VIEW', 'OPEN', 'CLICK')
					GROUP BY target_id
					""", Map.of(), rs -> {
				Object id = rs.getObject("target_id");
				if (id != null) {
					opens.put(id.toString(), rs.getInt("n"));
				}
			});
		}

		Set<String> following = idSet(
				"SELECT following_id FROM user_follows WHERE follower_id = :viewer AND status = 'ACCEPTED'", viewerId);
		Set<String> engaged = new HashSet<>();
		if (viewerId != null) {
			engaged.addAll(idSet("""
					SELECT DISTINCT p.author_user_id FROM social_post_reactions r
					JOIN social_posts p ON p.id = r.post_id
					WHERE r.user_id = :viewer AND r.created_at > NOW() - INTERVAL '30 days'
					""", viewerId));
			engaged.addAll(idSet("""
					SELECT DISTINCT p.author_user_id FROM social_post_comments c
					JOIN social_posts p ON p.id = c.post_id
					WHERE c.author_user_id = :viewer AND c.created_at > NOW() - INTERVAL '30 days'
					""", viewerId));
			if (viewerId != null) {
				engaged.remove(viewerId.toString());
			}
		}

		Viewer viewer = new Viewer(
				city,
				roleParam,
				following,
				engaged,
				preferences(viewerId, FeedRankingRules.HIDE_POST),
				preferences(viewerId, FeedRankingRules.MUTE_AUTHOR));

		Map<String, Map<String, Object>> byId = new HashMap<>();
		List<Candidate> candidates = new ArrayList<>();
		for (Map<String, Object> p : rows) {
			String id = String.valueOf(p.get("id"));
			byId.put(id, p);
			int reactions = intOf(p.get("totalReactions"), intOf(p.get("likeCount"), 0));
			candidates.add(new Candidate(
					id,
					String.valueOf(p.get("authorUserId")),
					p.get("authorRoleBadge") == null ? null : String.valueOf(p.get("authorRoleBadge")),
					p.get("city") == null ? null : String.valueOf(p.get("city")),
					instant(p.get("createdAt")),
					reactions,
					intOf(p.get("commentCount"), 0),
					intOf(p.get("repostCount"), 0),
					opens.getOrDefault(id, 0)));
		}

		List<Scored> ranked = FeedRankingRules.rankForYou(candidates, viewer, Instant.now());
		List<Map<String, Object>> posts = new ArrayList<>();
		for (Scored s : ranked) {
			Map<String, Object> p = byId.get(s.candidate().postId());
			if (p == null) {
				continue;
			}
			p.put("rankingReason", s.reason());
			p.put("rankingScore", s.score());
			posts.add(p);
			if (posts.size() >= limit) {
				break;
			}
		}
		out.put("city", city);
		out.put("total", posts.size());
		out.put("posts", posts);
		return out;
	}

	private static int intOf(Object v, int fallback) {
		if (v instanceof Number n) {
			return n.intValue();
		}
		return fallback;
	}

	private Map<String, Object> requirePost(UUID postId) {
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT id, author_user_id FROM social_posts WHERE id = :id", Map.of("id", postId));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Post not found.");
		}
		return rows.get(0);
	}

	private void savePreference(UUID userId, String kind, String value) {
		db.update("""
				INSERT INTO user_feed_preferences (id, user_id, kind, target_value)
				VALUES (:id, :user, :kind, :value)
				ON CONFLICT (user_id, kind, target_value) DO NOTHING
				""",
				new MapSqlParameterSource("id", UUID.randomUUID())
						.addValue("user", userId)
						.addValue("kind", kind)
						.addValue("value", value));
	}

	/** NOT_INTERESTED hides the post, MUTE_AUTHOR mutes its author, UNDO clears both for this post. */
	@Transactional
	public Map<String, Object> feedback(UUID userId, UUID postId, String rawAction) {
		String action = FeedRankingRules.requireFeedbackAction(rawAction);
		Map<String, Object> post = requirePost(postId);
		String authorId = String.valueOf(post.get("author_user_id"));
		if (action.equals("NOT_INTERESTED")) {
			savePreference(userId, FeedRankingRules.HIDE_POST, postId.toString());
		} else if (action.equals("MUTE_AUTHOR")) {
			if (authorId.equals(userId.toString())) {
				throw ApiException.bad("You can't mute yourself.");
			}
			savePreference(userId, FeedRankingRules.MUTE_AUTHOR, authorId);
		} else {
			db.update("""
					DELETE FROM user_feed_preferences
					WHERE user_id = :user AND ((kind = 'HIDE_POST' AND target_value = :post) OR (kind = 'MUTE_AUTHOR' AND target_value = :author))
					""",
					Map.of("user", userId, "post", postId.toString(), "author", authorId));
		}
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("postId", postId.toString());
		out.put("authorUserId", authorId);
		out.put("action", action);
		out.put("hiddenPost", preferences(userId, FeedRankingRules.HIDE_POST).contains(postId.toString()));
		out.put("mutedAuthor", preferences(userId, FeedRankingRules.MUTE_AUTHOR).contains(authorId));
		return out;
	}

	/** Logs a VIEW / OPEN / CLICK / SHARE for a post, event or shop. Signed-out visitors may log with a visitor key. */
	public Map<String, Object> logInteraction(AuthUser user, InteractionRequest req) {
		if (req == null) {
			throw ApiException.bad("Interaction details are required.");
		}
		String targetType = FeedRankingRules.requireTargetType(req.targetType());
		String action = FeedRankingRules.requireInteractionAction(req.action());
		UUID targetId = FeedRankingRules.requireUuid(req.targetId(), "targetId");
		UUID userId = null;
		if (user != null && !user.isStaff() && user.staffId() == null) {
			userId = user.id();
		}
		String visitor = req.visitorKey() == null ? null : req.visitorKey().trim();
		if (visitor != null && visitor.length() > 64) {
			visitor = visitor.substring(0, 64);
		}
		if (visitor != null && visitor.isEmpty()) {
			visitor = null;
		}
		String city = req.city() == null ? null : req.city().trim();
		if (city != null && city.length() > 120) {
			city = city.substring(0, 120);
		}
		db.update("""
				INSERT INTO feed_interactions (id, user_id, visitor_key, target_type, target_id, action, city)
				VALUES (:id, :user, :visitor, :type, :target, :action, :city)
				""",
				new MapSqlParameterSource("id", UUID.randomUUID())
						.addValue("user", userId)
						.addValue("visitor", visitor)
						.addValue("type", targetType)
						.addValue("target", targetId)
						.addValue("action", action)
						.addValue("city", city == null || city.isEmpty() ? null : city));
		return Map.of("logged", true, "targetType", targetType, "action", action);
	}
}

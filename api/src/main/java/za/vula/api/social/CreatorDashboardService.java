package za.vula.api.social;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Lean Creator Dashboard metrics for the signed-in Azantix member.
 * Queries real Postgres tables only and returns honest zeros when empty.
 */
@Service
public class CreatorDashboardService {
	private static final int WEEKLY_POST_TARGET = 5;
	private static final int WEEKLY_COMMENT_TARGET = 10;
	private static final int WEEKLY_REACTION_TARGET = 10;

	private final NamedParameterJdbcTemplate db;
	private final SocialService social;

	public CreatorDashboardService(NamedParameterJdbcTemplate db, SocialService social) {
		this.db = db;
		this.social = social;
	}

	public Map<String, Object> dashboard(UUID userId, String rawRange) {
		social.ensureProfile(userId);
		String range = SocialRules.normalizeDashboardRange(rawRange);
		OffsetDateTime now = OffsetDateTime.now();
		OffsetDateTime start = switch (range) {
			case "today" -> now.minusHours(24);
			case "7d" -> now.minusDays(7);
			default -> now.minusDays(28);
		};
		OffsetDateTime prevStart = switch (range) {
			case "today" -> start.minusHours(24);
			case "7d" -> start.minusDays(7);
			default -> start.minusDays(28);
		};
		OffsetDateTime weekStart = now.minusDays(7);

		Map<String, Object> profile = db.queryForMap("""
				SELECT
				  p.handle,
				  p.display_name,
				  p.avatar_url,
				  (SELECT count(*) FROM user_follows f WHERE f.following_id = p.user_id AND f.status = 'ACCEPTED') AS follower_count,
				  (SELECT count(*) FROM social_posts sp WHERE sp.author_user_id = p.user_id) AS posts_count
				FROM user_profiles p
				WHERE p.user_id = :me
				""", Map.of("me", userId));

		List<Map<String, Object>> unansweredComments = db.query("""
				SELECT
				  c.id,
				  c.post_id,
				  left(coalesce(sp.caption, ''), 80) AS post_snippet,
				  left(coalesce(c.body, ''), 120) AS comment_snippet,
				  c.created_at,
				  p.handle AS actor_handle,
				  p.display_name AS actor_name,
				  p.avatar_url AS actor_avatar
				FROM social_post_comments c
				JOIN social_posts sp ON sp.id = c.post_id
				JOIN user_profiles p ON p.user_id = c.author_user_id
				WHERE sp.author_user_id = :me
				  AND c.author_user_id <> :me
				  AND NOT EXISTS (
				    SELECT 1 FROM social_post_comments reply
				    WHERE reply.post_id = c.post_id
				      AND reply.author_user_id = :me
				      AND reply.created_at > c.created_at
				  )
				ORDER BY c.created_at DESC
				LIMIT 10
				""",
				Map.of("me", userId),
				(rs, rowNum) -> {
					Map<String, Object> row = new LinkedHashMap<>();
					row.put("id", rs.getObject("id", UUID.class));
					row.put("postId", rs.getObject("post_id", UUID.class));
					row.put("postSnippet", rs.getString("post_snippet"));
					row.put("commentSnippet", rs.getString("comment_snippet"));
					row.put("actorHandle", rs.getString("actor_handle"));
					row.put("actorName", rs.getString("actor_name"));
					row.put("actorAvatar", rs.getString("actor_avatar"));
					row.put("createdAt", rs.getObject("created_at", OffsetDateTime.class));
					return row;
				});

		long weekPosts = queryLong(
				"SELECT count(*) FROM social_posts WHERE author_user_id = :me AND created_at >= :since",
				new MapSqlParameterSource("me", userId).addValue("since", weekStart));
		long weekComments = queryLong(
				"SELECT count(*) FROM social_post_comments WHERE author_user_id = :me AND created_at >= :since",
				new MapSqlParameterSource("me", userId).addValue("since", weekStart));
		long weekReactions = queryLong("""
				SELECT count(*) FROM social_post_reactions r
				JOIN social_posts sp ON sp.id = r.post_id
				WHERE sp.author_user_id = :me AND r.created_at >= :since
				""",
				new MapSqlParameterSource("me", userId).addValue("since", weekStart));

		long views = countViews(userId, start, now);
		long prevViews = countViews(userId, prevStart, start);

		long engagement = countEngagement(userId, start, now);
		long prevEngagement = countEngagement(userId, prevStart, start);

		long follows = countFollows(userId, start, now);
		long prevFollows = countFollows(userId, prevStart, start);

		long earningsCents = sumEarningsCents(userId, start, now);
		long prevEarningsCents = sumEarningsCents(userId, prevStart, start);

		Map<String, Object> creator = new LinkedHashMap<>();
		creator.put("handle", profile.get("handle"));
		creator.put("displayName", profile.get("display_name"));
		creator.put("avatarUrl", profile.get("avatar_url"));
		creator.put("followerCount", ((Number) profile.get("follower_count")).longValue());
		creator.put("postsCount", ((Number) profile.get("posts_count")).longValue());

		Map<String, Object> thisWeek = new LinkedHashMap<>();
		thisWeek.put("postsCount", weekPosts);
		thisWeek.put("postsTarget", WEEKLY_POST_TARGET);
		thisWeek.put("commentsCount", weekComments);
		thisWeek.put("commentsTarget", WEEKLY_COMMENT_TARGET);
		thisWeek.put("reactionsCount", weekReactions);
		thisWeek.put("reactionsTarget", WEEKLY_REACTION_TARGET);

		Map<String, Object> analytics = new LinkedHashMap<>();
		analytics.put("range", range);
		analytics.put("views", views);
		analytics.put("viewsDeltaPct", SocialRules.percentDelta(views, prevViews));
		analytics.put("engagement", engagement);
		analytics.put("engagementDeltaPct", SocialRules.percentDelta(engagement, prevEngagement));
		analytics.put("follows", follows);
		analytics.put("followsDeltaPct", SocialRules.percentDelta(follows, prevFollows));
		analytics.put("earningsCents", earningsCents);
		analytics.put("earningsDeltaPct", SocialRules.percentDelta(earningsCents, prevEarningsCents));

		Map<String, Object> result = new LinkedHashMap<>();
		result.put("creator", creator);
		result.put("unansweredComments", unansweredComments);
		result.put("thisWeek", thisWeek);
		result.put("analytics", analytics);
		return result;
	}

	private long countViews(UUID userId, OffsetDateTime from, OffsetDateTime to) {
		return queryLong("""
				SELECT
				  (SELECT count(*) FROM feed_interactions fi
				   JOIN social_posts sp ON sp.id = fi.target_id
				   WHERE fi.target_type = 'POST'
				     AND sp.author_user_id = :me
				     AND fi.created_at >= :from AND fi.created_at < :to)
				+ (SELECT count(*) FROM feed_interactions fi
				   JOIN events e ON e.id = fi.target_id
				   JOIN organizers o ON o.id = e.organizer_id
				   WHERE fi.target_type = 'EVENT'
				     AND o.user_id = :me
				     AND fi.created_at >= :from AND fi.created_at < :to)
				""",
				new MapSqlParameterSource("me", userId).addValue("from", from).addValue("to", to));
	}

	private long countEngagement(UUID userId, OffsetDateTime from, OffsetDateTime to) {
		return queryLong("""
				SELECT
				  (SELECT count(*) FROM social_post_reactions r
				   JOIN social_posts sp ON sp.id = r.post_id
				   WHERE sp.author_user_id = :me
				     AND r.created_at >= :from AND r.created_at < :to)
				+ (SELECT count(*) FROM social_post_comments c
				   JOIN social_posts sp ON sp.id = c.post_id
				   WHERE sp.author_user_id = :me
				     AND c.created_at >= :from AND c.created_at < :to)
				""",
				new MapSqlParameterSource("me", userId).addValue("from", from).addValue("to", to));
	}

	private long countFollows(UUID userId, OffsetDateTime from, OffsetDateTime to) {
		return queryLong("""
				SELECT count(*) FROM user_follows
				WHERE following_id = :me
				  AND status = 'ACCEPTED'
				  AND updated_at >= :from AND updated_at < :to
				""",
				new MapSqlParameterSource("me", userId).addValue("from", from).addValue("to", to));
	}

	private long sumEarningsCents(UUID userId, OffsetDateTime from, OffsetDateTime to) {
		long organiserCents = queryLong("""
				SELECT coalesce(round(sum(ord.subtotal) * 100), 0)::bigint
				FROM orders ord
				JOIN events e ON e.id = ord.event_id
				JOIN organizers o ON o.id = e.organizer_id
				WHERE o.user_id = :me
				  AND ord.status = 'paid'
				  AND coalesce(ord.payment_completed_at, ord.created_at) >= :from
				  AND coalesce(ord.payment_completed_at, ord.created_at) < :to
				""",
				new MapSqlParameterSource("me", userId).addValue("from", from).addValue("to", to));
		long resaleCents = queryLong("""
				SELECT coalesce(round(sum(rl.asking_price) * 100), 0)::bigint
				FROM resale_listings rl
				WHERE rl.seller_id = :me
				  AND rl.status = 'sold'
				  AND coalesce(rl.sold_at, rl.created_at) >= :from
				  AND coalesce(rl.sold_at, rl.created_at) < :to
				""",
				new MapSqlParameterSource("me", userId).addValue("from", from).addValue("to", to));
		return organiserCents + resaleCents;
	}

	private long queryLong(String sql, MapSqlParameterSource params) {
		Long v = db.queryForObject(sql, params, Long.class);
		return v == null ? 0L : v;
	}
}

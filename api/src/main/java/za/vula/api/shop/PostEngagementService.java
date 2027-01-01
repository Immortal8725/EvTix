package za.vula.api.shop;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.security.AuthUser;
import za.vula.api.shop.PostEngagementRules.Action;
import za.vula.api.service.EngagementNotificationService;
import za.vula.api.social.SocialService;

/** Emoji reactions and comments on community posts (social_post_reactions, social_post_comments). */
@Service
public class PostEngagementService {
	private final NamedParameterJdbcTemplate db;
	private final SocialService socialService;
	private final EngagementNotificationService engagementNotifications;

	public PostEngagementService(NamedParameterJdbcTemplate db, SocialService socialService,
			EngagementNotificationService engagementNotifications) {
		this.db = db;
		this.socialService = socialService;
		this.engagementNotifications = engagementNotifications;
	}

	public record ReactRequest(String emoji) {}

	public record CommentRequest(String body) {}

	/** Door-staff (event PIN) sessions are not personal accounts and cannot react or comment. */
	public static AuthUser requireMember() {
		AuthUser user = AuthUser.current();
		if (user.isStaff() || user.staffId() != null) {
			throw ApiException.forbidden("Sign in with your own account to react or comment.");
		}
		return user;
	}

	private Map<String, Object> requirePost(UUID postId) {
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT id, author_user_id FROM social_posts WHERE id = :id",
				Map.of("id", postId));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Post not found.");
		}
		return rows.get(0);
	}

	private PostAudienceService audienceService;

	@Autowired
	public void setAudienceService(PostAudienceService audienceService) {
		this.audienceService = audienceService;
	}

	private void requireVisible(UUID postId, UUID viewerId) {
		if (audienceService != null) audienceService.requireVisible(postId, viewerId);
	}

	private void lockPost(UUID postId) {
		List<UUID> ids = db.query(
				"SELECT id FROM social_posts WHERE id = :id FOR UPDATE",
				Map.of("id", postId),
				(rs, i) -> rs.getObject("id", UUID.class));
		if (ids.isEmpty()) {
			throw ApiException.notFound("Post not found.");
		}
	}

	public Map<String, Integer> reactionCounts(UUID postId) {
		Map<String, Integer> counts = PostEngagementRules.emptyCounts();
		db.query(
				"SELECT emoji, COUNT(*) AS n FROM social_post_reactions WHERE post_id = :id GROUP BY emoji",
				Map.of("id", postId),
				rs -> {
					String emoji = rs.getString("emoji");
					if (counts.containsKey(emoji)) {
						counts.put(emoji, rs.getInt("n"));
					}
				});
		return counts;
	}

	public String myReaction(UUID postId, UUID userId) {
		if (userId == null) {
			return null;
		}
		List<String> rows = db.query(
				"SELECT emoji FROM social_post_reactions WHERE post_id = :p AND user_id = :u",
				Map.of("p", postId, "u", userId),
				(rs, i) -> rs.getString("emoji"));
		return rows.isEmpty() ? null : rows.get(0);
	}

	private Map<String, Object> reactionState(UUID postId, UUID userId) {
		Map<String, Integer> counts = reactionCounts(postId);
		int total = PostEngagementRules.total(counts);
		String mine = myReaction(postId, userId);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("postId", postId.toString());
		out.put("myReaction", mine);
		out.put("reactionCounts", counts);
		out.put("totalReactions", total);
		out.put("liked", mine != null);
		out.put("likeCount", total);
		return out;
	}

	private void syncLikeCount(UUID postId) {
		db.update("""
				UPDATE social_posts
				SET like_count = (SELECT COUNT(*) FROM social_post_reactions r WHERE r.post_id = social_posts.id)
				WHERE id = :id
				""", Map.of("id", postId));
	}

	/**
	 * Adds, switches or removes the caller's reaction. social_post_likes mirrors HEART reactions so older
	 * clients stay consistent, and like_count is recomputed as the total of all reactions.
	 */
	@Transactional
	public Map<String, Object> react(UUID userId, UUID postId, String rawEmoji) {
		String emoji = PostEngagementRules.requireEmoji(rawEmoji);
		requireVisible(postId, userId);
		lockPost(postId);
		String current = myReaction(postId, userId);
		Action action = PostEngagementRules.nextAction(current, emoji);
		Map<String, Object> key = Map.of("p", postId, "u", userId);
		switch (action) {
			case REMOVE -> {
				db.update("DELETE FROM social_post_reactions WHERE post_id = :p AND user_id = :u", key);
				db.update("DELETE FROM social_post_likes WHERE post_id = :p AND user_id = :u", key);
			}
			case SWITCH -> {
				db.update("UPDATE social_post_reactions SET emoji = :e, created_at = NOW() WHERE post_id = :p AND user_id = :u",
						new MapSqlParameterSource("p", postId).addValue("u", userId).addValue("e", emoji));
				if ("HEART".equals(emoji)) {
					db.update("INSERT INTO social_post_likes (post_id, user_id) VALUES (:p, :u) ON CONFLICT DO NOTHING", key);
				} else {
					db.update("DELETE FROM social_post_likes WHERE post_id = :p AND user_id = :u", key);
				}
			}
			case ADD -> {
				db.update("""
						INSERT INTO social_post_reactions (post_id, user_id, emoji) VALUES (:p, :u, :e)
						ON CONFLICT (post_id, user_id) DO UPDATE SET emoji = EXCLUDED.emoji
						""",
						new MapSqlParameterSource("p", postId).addValue("u", userId).addValue("e", emoji));
				if ("HEART".equals(emoji)) {
					db.update("INSERT INTO social_post_likes (post_id, user_id) VALUES (:p, :u) ON CONFLICT DO NOTHING", key);
				}
			}
		}
		syncLikeCount(postId);
		if (action == Action.ADD) {
			engagementNotifications.postReaction(postId, userId, emoji);
		}
		return reactionState(postId, userId);
	}

	private int commentCount(UUID postId) {
		Integer n = db.queryForObject(
				"SELECT comment_count FROM social_posts WHERE id = :id",
				Map.of("id", postId),
				Integer.class);
		return n == null ? 0 : n;
	}

	private static String roleBadge(String userRole, String shopType, boolean hasShop) {
		return ShopRules.deriveRoleBadge(userRole, shopType, hasShop);
	}

	private Map<String, Object> mapComment(ResultSet rs, UUID callerId, UUID postAuthorId, boolean admin) throws SQLException {
		Map<String, Object> m = new LinkedHashMap<>();
		UUID id = rs.getObject("id", UUID.class);
		UUID authorId = rs.getObject("author_user_id", UUID.class);
		m.put("id", id.toString());
		m.put("postId", rs.getObject("post_id", UUID.class).toString());
		Map<String, Object> author = new LinkedHashMap<>();
		author.put("id", authorId.toString());
		author.put("handle", rs.getString("author_handle"));
		author.put("name", rs.getString("author_name"));
		author.put("avatarUrl", rs.getString("author_avatar_url"));
		String badge = roleBadge(rs.getString("author_role"), rs.getString("author_shop_type"), rs.getBoolean("author_has_shop"));
		author.put("roleBadge", badge);
		m.put("author", author);
		// Flat copies for simple clients.
		m.put("authorUserId", authorId.toString());
		m.put("handle", rs.getString("author_handle"));
		m.put("name", rs.getString("author_name"));
		m.put("avatarUrl", rs.getString("author_avatar_url"));
		m.put("roleBadge", badge);
		m.put("body", rs.getString("body"));
		m.put("createdAt", rs.getObject("created_at", OffsetDateTime.class));
		m.put("canDelete", PostEngagementRules.canDeleteComment(callerId, authorId, postAuthorId, admin));
		return m;
	}

	private static final String COMMENT_SELECT = """
			SELECT c.id, c.post_id, c.author_user_id, c.body, c.created_at,
			       up.handle AS author_handle,
			       up.display_name AS author_name,
			       up.avatar_url AS author_avatar_url,
			       u.role AS author_role,
			       (SELECT s.shop_type FROM shops s WHERE s.owner_user_id = c.author_user_id AND s.active = TRUE
			          ORDER BY s.created_at DESC LIMIT 1) AS author_shop_type,
			       EXISTS (SELECT 1 FROM shops s2 WHERE s2.owner_user_id = c.author_user_id AND s2.active = TRUE) AS author_has_shop
			FROM social_post_comments c
			JOIN users u ON u.id = c.author_user_id
			LEFT JOIN user_profiles up ON up.user_id = c.author_user_id
			""";

	private Map<String, Object> fetchComment(UUID commentId, UUID callerId, UUID postAuthorId, boolean admin) {
		List<Map<String, Object>> rows = db.query(
				COMMENT_SELECT + " WHERE c.id = :id",
				Map.of("id", commentId),
				(rs, i) -> mapComment(rs, callerId, postAuthorId, admin));
		return rows.get(0);
	}

	private static UUID postAuthor(Map<String, Object> post) {
		Object v = post.get("author_user_id");
		return v instanceof UUID u ? u : UUID.fromString(String.valueOf(v));
	}

	public Map<String, Object> listComments(UUID postId, AuthUser viewer) {
		Map<String, Object> post = requirePost(postId);
		UUID postAuthorId = postAuthor(post);
		UUID callerId = viewer == null || viewer.isStaff() ? null : viewer.id();
		if (!(viewer != null && viewer.isAdmin())) requireVisible(postId, callerId);
		boolean admin = viewer != null && viewer.isAdmin();
		List<Map<String, Object>> comments = db.query(
				COMMENT_SELECT + " WHERE c.post_id = :p ORDER BY c.created_at ASC, c.id ASC LIMIT 500",
				Map.of("p", postId),
				(rs, i) -> mapComment(rs, callerId, postAuthorId, admin));
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("postId", postId.toString());
		out.put("comments", comments);
		out.put("total", comments.size());
		out.put("commentCount", commentCount(postId));
		return out;
	}

	@Transactional
	public Map<String, Object> addComment(AuthUser user, UUID postId, String rawBody) {
		String body = PostEngagementRules.requireCommentBody(rawBody);
		requireVisible(postId, user.id());
		lockPost(postId);
		UUID postAuthorId = postAuthor(requirePost(postId));
		socialService.ensureProfile(user.id());
		UUID commentId = UUID.randomUUID();
		db.update("""
				INSERT INTO social_post_comments (id, post_id, author_user_id, body)
				VALUES (:id, :p, :u, :body)
				""",
				new MapSqlParameterSource("id", commentId)
						.addValue("p", postId)
						.addValue("u", user.id())
						.addValue("body", body));
		db.update(
				"UPDATE social_posts SET comment_count = comment_count + 1 WHERE id = :id",
				Map.of("id", postId));
		engagementNotifications.postComment(postId, user.id(), commentId, body);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("comment", fetchComment(commentId, user.id(), postAuthorId, user.isAdmin()));
		out.put("commentCount", commentCount(postId));
		return out;
	}

	@Transactional
	public Map<String, Object> deleteComment(AuthUser user, UUID postId, UUID commentId) {
		lockPost(postId);
		UUID postAuthorId = postAuthor(requirePost(postId));
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT author_user_id FROM social_post_comments WHERE id = :c AND post_id = :p",
				Map.of("c", commentId, "p", postId));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Comment not found.");
		}
		Object a = rows.get(0).get("author_user_id");
		UUID authorId = a instanceof UUID u ? u : UUID.fromString(String.valueOf(a));
		if (!PostEngagementRules.canDeleteComment(user.id(), authorId, postAuthorId, user.isAdmin())) {
			throw ApiException.forbidden("You can only delete your own comments.");
		}
		int removed = db.update(
				"DELETE FROM social_post_comments WHERE id = :c AND post_id = :p",
				Map.of("c", commentId, "p", postId));
		if (removed > 0) {
			db.update(
					"UPDATE social_posts SET comment_count = GREATEST(0, comment_count - 1) WHERE id = :id",
					Map.of("id", postId));
		}
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("deleted", removed > 0);
		out.put("commentCount", commentCount(postId));
		return out;
	}
}

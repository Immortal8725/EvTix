package za.vula.api.engagement;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.security.AuthUser;
import za.vula.api.service.EngagementNotificationService;
import za.vula.api.social.SocialService;

/**
 * Server-backed Like, Save, Going and comments on events in the Home event feed
 * (event_engagements, event_comments). Replaces the old on-device-only choices.
 */
@Service
public class EventEngagementService {
	private final NamedParameterJdbcTemplate db;
	private final SocialService socialService;
	private final EngagementNotificationService engagementNotifications;

	public EventEngagementService(NamedParameterJdbcTemplate db, SocialService socialService,
			EngagementNotificationService engagementNotifications) {
		this.db = db;
		this.socialService = socialService;
		this.engagementNotifications = engagementNotifications;
	}

	public record EngageRequest(String kind) {}

	public record CommentRequest(String body) {}

	/** Door-staff (event PIN) sessions are not personal accounts and cannot engage. */
	public static AuthUser requireMember() {
		AuthUser user = AuthUser.current();
		if (user.isStaff() || user.staffId() != null) {
			throw ApiException.forbidden("Sign in with your own account to like, save or comment.");
		}
		return user;
	}

	private static UUID viewerId(AuthUser viewer) {
		if (viewer == null || viewer.isStaff() || viewer.staffId() != null) return null;
		return viewer.id();
	}

	private void requireEvent(UUID eventId) {
		Integer n = db.queryForObject("SELECT COUNT(*) FROM events WHERE id = :id", Map.of("id", eventId), Integer.class);
		if (n == null || n == 0) {
			throw ApiException.notFound("Event not found.");
		}
	}

	private static Map<String, Object> emptyState(UUID eventId) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("eventId", eventId.toString());
		m.put("likeCount", 0);
		m.put("saveCount", 0);
		m.put("goingCount", 0);
		m.put("commentCount", 0);
		m.put("liked", false);
		m.put("saved", false);
		m.put("going", false);
		return m;
	}

	/**
	 * Counts per event, plus the viewer's own flags when signed in. Every aggregate is a correlated
	 * sub-select on e.id (the grouped key is not needed), so there are no ungrouped outer columns.
	 */
	public Map<String, Object> batch(List<UUID> ids, AuthUser viewer) {
		UUID me = viewerId(viewer);
		Map<String, Map<String, Object>> byId = new LinkedHashMap<>();
		for (UUID id : ids) byId.put(id.toString(), emptyState(id));
		if (!ids.isEmpty()) {
			db.query("""
					SELECT e.id AS event_id,
					       (SELECT COUNT(*) FROM event_engagements x WHERE x.event_id = e.id AND x.kind = 'LIKE') AS like_count,
					       (SELECT COUNT(*) FROM event_engagements x WHERE x.event_id = e.id AND x.kind = 'SAVE') AS save_count,
					       (SELECT COUNT(*) FROM event_engagements x WHERE x.event_id = e.id AND x.kind = 'GOING') AS going_count,
					       (SELECT COUNT(*) FROM event_comments c WHERE c.event_id = e.id AND c.deleted_at IS NULL) AS comment_count
					FROM events e
					WHERE e.id IN (:ids)
					""",
					new MapSqlParameterSource("ids", ids),
					rs -> {
						Map<String, Object> m = byId.get(rs.getObject("event_id", UUID.class).toString());
						if (m == null) return;
						m.put("likeCount", rs.getInt("like_count"));
						m.put("saveCount", rs.getInt("save_count"));
						m.put("goingCount", rs.getInt("going_count"));
						m.put("commentCount", rs.getInt("comment_count"));
					});
			if (me != null) {
				db.query("SELECT event_id, kind FROM event_engagements WHERE user_id = :u AND event_id IN (:ids)",
						new MapSqlParameterSource("ids", ids).addValue("u", me),
						rs -> {
							Map<String, Object> m = byId.get(rs.getObject("event_id", UUID.class).toString());
							if (m == null) return;
							switch (rs.getString("kind")) {
								case "LIKE" -> m.put("liked", true);
								case "SAVE" -> m.put("saved", true);
								case "GOING" -> m.put("going", true);
								default -> { }
							}
						});
			}
		}
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("events", new ArrayList<>(byId.values()));
		out.put("engagements", byId);
		out.put("signedIn", me != null);
		return out;
	}

	public Map<String, Object> state(UUID eventId, UUID me) {
		Map<String, Object> all = batch(List.of(eventId), me == null ? null : new AuthUser(me, "buyer", null, null, null, null));
		@SuppressWarnings("unchecked")
		List<Map<String, Object>> list = (List<Map<String, Object>>) all.get("events");
		return list.get(0);
	}

	/** Adds the engagement if missing, removes it if present. */
	@Transactional
	public Map<String, Object> toggle(UUID userId, UUID eventId, String rawKind) {
		String kind = EventEngagementRules.requireKind(rawKind);
		requireEvent(eventId);
		MapSqlParameterSource key = new MapSqlParameterSource("e", eventId).addValue("u", userId).addValue("k", kind);
		int removed = db.update("DELETE FROM event_engagements WHERE event_id = :e AND user_id = :u AND kind = :k", key);
		boolean active;
		if (removed > 0) {
			active = false;
		} else {
			db.update("""
					INSERT INTO event_engagements (event_id, user_id, kind) VALUES (:e, :u, :k)
					ON CONFLICT (event_id, user_id, kind) DO NOTHING
					""", key);
			active = true;
			// Only toggle-ON of LIKE / GOING notifies the organiser (SAVE is a private bookmark).
			engagementNotifications.eventEngaged(eventId, userId, kind);
		}
		Map<String, Object> out = state(eventId, userId);
		out.put("kind", kind);
		out.put("active", active);
		return out;
	}

	private static final String COMMENT_SELECT = """
			SELECT c.id, c.event_id, c.user_id, c.body, c.created_at,
			       up.handle AS author_handle,
			       up.display_name AS author_name,
			       up.avatar_url AS author_avatar_url
			FROM event_comments c
			LEFT JOIN user_profiles up ON up.user_id = c.user_id
			""";

	private static Map<String, Object> mapComment(ResultSet rs, UUID me, boolean admin) throws SQLException {
		Map<String, Object> m = new LinkedHashMap<>();
		UUID author = rs.getObject("user_id", UUID.class);
		m.put("id", rs.getObject("id", UUID.class).toString());
		m.put("eventId", rs.getObject("event_id", UUID.class).toString());
		m.put("userId", author.toString());
		m.put("handle", rs.getString("author_handle"));
		m.put("displayName", rs.getString("author_name"));
		m.put("avatarUrl", rs.getString("author_avatar_url"));
		m.put("body", rs.getString("body"));
		m.put("createdAt", rs.getObject("created_at", OffsetDateTime.class));
		boolean owner = me != null && me.equals(author);
		m.put("isOwner", owner);
		m.put("canDelete", EventEngagementRules.canDeleteComment(me, author, admin));
		return m;
	}

	private int commentCount(UUID eventId) {
		Integer n = db.queryForObject(
				"SELECT COUNT(*) FROM event_comments WHERE event_id = :e AND deleted_at IS NULL",
				Map.of("e", eventId), Integer.class);
		return n == null ? 0 : n;
	}

	/** Non-deleted comments, oldest first so the conversation reads top to bottom. */
	public Map<String, Object> listComments(UUID eventId, AuthUser viewer) {
		requireEvent(eventId);
		UUID me = viewerId(viewer);
		boolean admin = viewer != null && viewer.isAdmin();
		List<Map<String, Object>> comments = db.query(
				COMMENT_SELECT + " WHERE c.event_id = :e AND c.deleted_at IS NULL ORDER BY c.created_at ASC, c.id ASC LIMIT 500",
				Map.of("e", eventId),
				(rs, i) -> mapComment(rs, me, admin));
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("eventId", eventId.toString());
		out.put("comments", comments);
		out.put("commentCount", commentCount(eventId));
		return out;
	}

	@Transactional
	public Map<String, Object> addComment(AuthUser user, UUID eventId, String rawBody) {
		String body = EventEngagementRules.requireCommentBody(rawBody);
		requireEvent(eventId);
		socialService.ensureProfile(user.id());
		UUID id = UUID.randomUUID();
		db.update("INSERT INTO event_comments (id, event_id, user_id, body) VALUES (:id, :e, :u, :b)",
				new MapSqlParameterSource("id", id).addValue("e", eventId).addValue("u", user.id()).addValue("b", body));
		engagementNotifications.eventComment(eventId, user.id(), id, body);
		Map<String, Object> comment = db.query(COMMENT_SELECT + " WHERE c.id = :id", Map.of("id", id),
				(rs, i) -> mapComment(rs, user.id(), user.isAdmin())).get(0);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("comment", comment);
		out.put("commentCount", commentCount(eventId));
		return out;
	}

	/** Soft delete: the row stays with deleted_at set and drops out of every list and count. */
	@Transactional
	public Map<String, Object> deleteComment(AuthUser user, UUID eventId, UUID commentId) {
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT user_id FROM event_comments WHERE id = :c AND event_id = :e AND deleted_at IS NULL",
				Map.of("c", commentId, "e", eventId));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Comment not found.");
		}
		Object a = rows.get(0).get("user_id");
		UUID author = a instanceof UUID u ? u : UUID.fromString(String.valueOf(a));
		if (!EventEngagementRules.canDeleteComment(user.id(), author, user.isAdmin())) {
			throw ApiException.forbidden("You can only delete your own comments.");
		}
		int removed = db.update(
				"UPDATE event_comments SET deleted_at = NOW() WHERE id = :c AND event_id = :e AND deleted_at IS NULL",
				Map.of("c", commentId, "e", eventId));
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("deleted", removed > 0);
		out.put("commentCount", commentCount(eventId));
		return out;
	}
}

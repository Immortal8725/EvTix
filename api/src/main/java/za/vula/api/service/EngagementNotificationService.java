package za.vula.api.service;

import java.sql.Connection;
import java.sql.Savepoint;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceUtils;
import org.springframework.stereotype.Service;

/**
 * In-app notifications for engagement: when someone else likes, reacts to, marks Going on, comments on
 * or replies to your social post, event or Story, a row is written to notification_logs
 * (channel 'inapp', template 'engage_*') with the actor's name/handle, short copy and a link.
 *
 * Rules:
 * - never notify yourself;
 * - only call on toggle ON (callers skip toggle-off and emoji switches);
 * - dedupe: skip when the same actor already has an identical notification on the same target that is
 *   still unread or was sent in the last 24 hours (stops like/unlike/like spam);
 * - never fail the engagement action: the insert runs inside a JDBC savepoint, so any error rolls back
 *   only the notification and leaves the caller's transaction usable.
 */
@Service
public class EngagementNotificationService {
	private static final Logger log = LoggerFactory.getLogger(EngagementNotificationService.class);

	public static final String PREFIX = "engage_";
	public static final String POST_REACTION = "engage_post_reaction";
	public static final String POST_COMMENT = "engage_post_comment";
	public static final String EVENT_LIKE = "engage_event_like";
	public static final String EVENT_GOING = "engage_event_going";
	public static final String EVENT_COMMENT = "engage_event_comment";
	public static final String STORY_REACTION = "engage_story_reaction";
	public static final String STORY_REPLY = "engage_story_reply";
	public static final String POST_THREAD_COMMENT = "engage_post_thread_comment";
	public static final String EVENT_THREAD_COMMENT = "engage_event_thread_comment";

	/** At most this many recent participants are notified per new comment. */
	static final int PARTICIPANT_LIMIT = 50;

	private final NamedParameterJdbcTemplate db;
	private final DataSource dataSource;
	/** Browser Web Push hook (V86). No-op until VAPID keys are configured. */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	private za.vula.api.push.PushNotificationService webPush;

	public EngagementNotificationService(NamedParameterJdbcTemplate db, DataSource dataSource) {
		this.db = db;
		this.dataSource = dataSource;
	}

	public static String emojiChar(String emoji) {
		if (emoji == null) return "❤️";
		return switch (emoji.toUpperCase()) {
			case "FIRE" -> "🔥";
			case "CLAP" -> "👏";
			case "LAUGH" -> "😂";
			case "HYPE" -> "🙌";
			default -> "❤️";
		};
	}

	static String snippet(String text, int max) {
		if (text == null) return "";
		String t = text.trim().replaceAll("\\s+", " ");
		return t.length() <= max ? t : t.substring(0, Math.max(0, max - 1)).trim() + "…";
	}

	private record Actor(String label) {}

	private Actor actor(UUID actorId) {
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT up.display_name, up.handle, u.first_name
				FROM users u LEFT JOIN user_profiles up ON up.user_id = u.id
				WHERE u.id = :id
				""", Map.of("id", actorId));
		if (rows.isEmpty()) return new Actor("Someone");
		Map<String, Object> r = rows.get(0);
		String name = str(r.get("display_name"));
		if (name.isBlank()) name = str(r.get("first_name"));
		String handle = str(r.get("handle"));
		// Default profiles use "@handle" as the display name; never repeat it.
		if (name.startsWith("@") || name.equalsIgnoreCase(handle)) name = "";
		if (!name.isBlank() && !handle.isBlank()) return new Actor(name + " (@" + handle + ")");
		if (!handle.isBlank()) return new Actor("@" + handle);
		if (!name.isBlank()) return new Actor(name);
		return new Actor("Someone");
	}

	private static String str(Object o) {
		return o == null ? "" : String.valueOf(o).trim();
	}

	/**
	 * Writes one notification unless it is a self-action or a duplicate. dedupeTarget identifies the
	 * target for dedupe (for comments/replies pass the comment id so each new comment notifies).
	 */
	public void notifyOwner(UUID ownerId, UUID actorId, String template, String body, String link, String dedupeTarget) {
		if (ownerId == null || actorId == null || ownerId.equals(actorId)) {
			return;
		}
		Connection conn = DataSourceUtils.getConnection(dataSource);
		Savepoint sp = null;
		try {
			sp = conn.setSavepoint("engage_notif");
			String key = template + ":" + actorId + ":" + dedupeTarget;
			Integer dup = db.queryForObject("""
					SELECT COUNT(*) FROM notification_logs
					WHERE user_id = :o AND dedupe_key = :k
					  AND (read_at IS NULL OR sent_at > NOW() - INTERVAL '24 hours')
					""", new MapSqlParameterSource("o", ownerId).addValue("k", key), Integer.class);
			if (dup == null || dup == 0) {
				db.update("""
						INSERT INTO notification_logs
						  (id, user_id, channel, template, recipient, body, status, sent_at, link, actor_user_id, dedupe_key, read_at)
						VALUES
						  (:id, :o, 'inapp', :t, 'in-app', :b, 'logged', NOW(), :l, :a, :k, NULL)
						""",
						new MapSqlParameterSource("id", UUID.randomUUID())
								.addValue("o", ownerId)
								.addValue("t", template)
								.addValue("b", body)
								.addValue("l", link)
								.addValue("a", actorId)
								.addValue("k", key));
				pushAlongside(ownerId, template, body, link);
			}
			conn.releaseSavepoint(sp);
		} catch (Exception e) {
			if (sp != null) {
				try {
					conn.rollback(sp);
					conn.releaseSavepoint(sp);
				} catch (Exception ignored) {
					// Nothing more to do; the engagement itself must still succeed.
				}
			}
			log.warn("Engagement notification {} skipped: {}", template, e.getClass().getSimpleName());
		} finally {
			DataSourceUtils.releaseConnection(conn, dataSource);
		}
	}

	/** Mirrors a freshly stored in-app notification to the owner's subscribed browsers. Never fails the caller. */
	private void pushAlongside(UUID ownerId, String template, String body, String link) {
		if (webPush == null) return;
		try {
			webPush.notifyUser(ownerId, pushTitle(template), body, link);
		} catch (RuntimeException ignored) {
			// Push is best-effort; the in-app notification is already stored.
		}
	}

	static String pushTitle(String template) {
		if (template == null) return "Azantix";
		if (template.startsWith("rsvp_")) return "Azantix RSVP";
		if (template.startsWith("booking_request")) return "Azantix booking request";
		return "Azantix";
	}

	/** A reaction was added to a social post (not removed, not switched). */
	public void postReaction(UUID postId, UUID actorId, String emoji) {
		try {
			List<UUID> owners = db.query("SELECT author_user_id FROM social_posts WHERE id = :p", Map.of("p", postId),
					(rs, i) -> rs.getObject("author_user_id", UUID.class));
			if (owners.isEmpty()) return;
			String verb = emoji == null || "HEART".equalsIgnoreCase(emoji)
					? "liked your post"
					: "reacted " + emojiChar(emoji) + " to your post";
			notifyOwner(owners.get(0), actorId, POST_REACTION, actor(actorId).label() + " " + verb + ".",
					"/posts?post=" + postId, postId.toString());
		} catch (Exception e) {
			log.warn("Post reaction notification skipped: {}", e.getClass().getSimpleName());
		}
	}

	public void postComment(UUID postId, UUID actorId, UUID commentId, String commentBody) {
		try {
			List<UUID> owners = db.query("SELECT author_user_id FROM social_posts WHERE id = :p", Map.of("p", postId),
					(rs, i) -> rs.getObject("author_user_id", UUID.class));
			if (owners.isEmpty()) return;
			String snip = snippet(commentBody, 80);
			notifyOwner(owners.get(0), actorId, POST_COMMENT,
					actor(actorId).label() + " commented on your post" + (snip.isEmpty() ? "." : ": “" + snip + "”"),
					"/posts?post=" + postId, commentId.toString());
		} catch (Exception e) {
			log.warn("Post comment notification skipped: {}", e.getClass().getSimpleName());
		}
		postCommentParticipants(postId, actorId, commentId);
	}

	private record EventOwner(UUID owner, String slug, String title) {}

	private EventOwner eventOwner(UUID eventId) {
		List<EventOwner> rows = db.query("""
				SELECT o.user_id AS owner, e.slug, e.title
				FROM events e JOIN organizers o ON o.id = e.organizer_id
				WHERE e.id = :e
				""", Map.of("e", eventId),
				(rs, i) -> new EventOwner(rs.getObject("owner", UUID.class), rs.getString("slug"), rs.getString("title")));
		return rows.isEmpty() ? null : rows.get(0);
	}

	private static String eventLink(EventOwner ev, UUID eventId) {
		return "/events/" + (ev.slug() == null || ev.slug().isBlank() ? eventId.toString() : ev.slug());
	}

	private static String eventName(EventOwner ev) {
		String t = snippet(ev.title(), 60);
		return t.isEmpty() ? "your event" : "your event " + t;
	}

	/** LIKE or GOING toggled ON. SAVE is a private bookmark and never notifies. */
	public void eventEngaged(UUID eventId, UUID actorId, String kind) {
		try {
			String template;
			String verb;
			if ("LIKE".equals(kind)) {
				template = EVENT_LIKE;
				verb = "liked ";
			} else if ("GOING".equals(kind)) {
				template = EVENT_GOING;
				verb = "is going to ";
			} else {
				return;
			}
			EventOwner ev = eventOwner(eventId);
			if (ev == null) return;
			notifyOwner(ev.owner(), actorId, template, actor(actorId).label() + " " + verb + eventName(ev) + ".",
					eventLink(ev, eventId), eventId.toString());
		} catch (Exception e) {
			log.warn("Event engagement notification skipped: {}", e.getClass().getSimpleName());
		}
	}

	public void eventComment(UUID eventId, UUID actorId, UUID commentId, String commentBody) {
		try {
			EventOwner ev = eventOwner(eventId);
			if (ev == null) return;
			String snip = snippet(commentBody, 80);
			notifyOwner(ev.owner(), actorId, EVENT_COMMENT,
					actor(actorId).label() + " commented on " + eventName(ev) + (snip.isEmpty() ? "." : ": “" + snip + "”"),
					eventLink(ev, eventId), commentId.toString());
		} catch (Exception e) {
			log.warn("Event comment notification skipped: {}", e.getClass().getSimpleName());
		}
		eventCommentParticipants(eventId, actorId, commentId);
	}

	private UUID storyOwner(UUID storyId) {
		List<UUID> owners = db.query("SELECT user_id FROM user_stories WHERE id = :s", Map.of("s", storyId),
				(rs, i) -> rs.getObject("user_id", UUID.class));
		return owners.isEmpty() ? null : owners.get(0);
	}

	/** A reaction was added or switched on a Story (not removed). */
	public void storyReaction(UUID storyId, UUID actorId, String emoji) {
		try {
			UUID owner = storyOwner(storyId);
			if (owner == null) return;
			notifyOwner(owner, actorId, STORY_REACTION,
					actor(actorId).label() + " reacted " + emojiChar(emoji) + " to your story.",
					"/", storyId.toString());
		} catch (Exception e) {
			log.warn("Story reaction notification skipped: {}", e.getClass().getSimpleName());
		}
	}

	public void storyReply(UUID storyId, UUID actorId, UUID replyId, String replyBody) {
		try {
			UUID owner = storyOwner(storyId);
			if (owner == null) return;
			String snip = snippet(replyBody, 80);
			notifyOwner(owner, actorId, STORY_REPLY,
					actor(actorId).label() + " replied to your story" + (snip.isEmpty() ? "." : ": “" + snip + "”"),
					"/", replyId.toString());
		} catch (Exception e) {
			log.warn("Story reply notification skipped: {}", e.getClass().getSimpleName());
		}
	}


	/** Runs work inside a savepoint so a SQL error cannot abort the caller's engagement transaction. */
	private <T> T guarded(String what, java.util.function.Supplier<T> work, T fallback) {
		Connection conn = DataSourceUtils.getConnection(dataSource);
		Savepoint sp = null;
		try {
			sp = conn.setSavepoint("engage_lookup");
			T result = work.get();
			conn.releaseSavepoint(sp);
			return result;
		} catch (Exception e) {
			if (sp != null) {
				try {
					conn.rollback(sp);
					conn.releaseSavepoint(sp);
				} catch (Exception ignored) {
					// The engagement itself must still succeed.
				}
			}
			log.warn("Engagement notification {} skipped: {}", what, e.getClass().getSimpleName());
			return fallback;
		} finally {
			DataSourceUtils.releaseConnection(conn, dataSource);
		}
	}

	private record Participant(UUID userId, boolean commented) {}

	/**
	 * Notifies up to 50 recent participants (people who previously liked/reacted or commented) of a new
	 * comment. The actor and the owner are excluded, so the owner only gets their own "commented on your
	 * post/event" notification. Someone who both liked and commented gets the "commented on" wording.
	 */
	private void notifyParticipants(List<Participant> participants, UUID ownerId, UUID actorId, String template,
			String link, String target, java.util.function.Function<Participant, String> copy) {
		java.util.Set<UUID> seen = new java.util.HashSet<>();
		int sent = 0;
		for (Participant p : participants) {
			if (sent >= PARTICIPANT_LIMIT) break;
			UUID recipient = p.userId();
			if (recipient == null || recipient.equals(actorId) || recipient.equals(ownerId)) continue;
			if (!seen.add(recipient)) continue;
			notifyOwner(recipient, actorId, template, copy.apply(p), link, target);
			sent++;
		}
	}

	private za.vula.api.shop.PostAudienceService audienceService;

	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setAudienceService(za.vula.api.shop.PostAudienceService audienceService) {
		this.audienceService = audienceService;
	}

	void postCommentParticipants(UUID postId, UUID actorId, UUID commentId) {
		guarded(POST_THREAD_COMMENT, () -> {
			List<UUID> owners = db.query("SELECT author_user_id FROM social_posts WHERE id = :p", Map.of("p", postId),
					(rs, i) -> rs.getObject("author_user_id", UUID.class));
			if (owners.isEmpty()) return null;
			UUID owner = owners.get(0);
			List<Participant> parts = db.query("""
					SELECT user_id, BOOL_OR(commented) AS commented, MAX(created_at) AS last_at
					FROM (
					  SELECT user_id, FALSE AS commented, created_at FROM social_post_reactions WHERE post_id = :p
					  UNION ALL
					  SELECT user_id, FALSE AS commented, created_at FROM social_post_likes WHERE post_id = :p
					  UNION ALL
					  SELECT author_user_id AS user_id, TRUE AS commented, created_at FROM social_post_comments
					    WHERE post_id = :p AND id <> :c
					) x
					WHERE user_id <> :a AND user_id <> :o
					GROUP BY user_id
					ORDER BY last_at DESC
					LIMIT 50
					""",
					new MapSqlParameterSource("p", postId).addValue("c", commentId).addValue("a", actorId).addValue("o", owner),
					(rs, i) -> new Participant(rs.getObject("user_id", UUID.class), rs.getBoolean("commented")));
			if (audienceService != null) {
				// Don't tell people about activity on a post they can no longer see.
				parts = parts.stream().filter(p -> audienceService.canView(postId, p.userId())).toList();
			}
			String label = actor(actorId).label();
			notifyParticipants(parts, owner, actorId, POST_THREAD_COMMENT, "/posts?post=" + postId, commentId.toString(),
					p -> label + (p.commented()
							? " also commented on a post you commented on."
							: " also commented on a post you liked."));
			return null;
		}, null);
	}

	void eventCommentParticipants(UUID eventId, UUID actorId, UUID commentId) {
		guarded(EVENT_THREAD_COMMENT, () -> {
			EventOwner ev = eventOwner(eventId);
			if (ev == null) return null;
			UUID owner = ev.owner();
			List<Participant> parts = db.query("""
					SELECT user_id, BOOL_OR(commented) AS commented, MAX(created_at) AS last_at
					FROM (
					  SELECT user_id, FALSE AS commented, created_at FROM event_engagements
					    WHERE event_id = :e AND kind = 'LIKE'
					  UNION ALL
					  SELECT user_id, TRUE AS commented, created_at FROM event_comments
					    WHERE event_id = :e AND deleted_at IS NULL AND id <> :c
					) x
					WHERE user_id <> :a AND (:o::uuid IS NULL OR user_id <> :o)
					GROUP BY user_id
					ORDER BY last_at DESC
					LIMIT 50
					""",
					new MapSqlParameterSource("e", eventId).addValue("c", commentId).addValue("a", actorId).addValue("o", owner),
					(rs, i) -> new Participant(rs.getObject("user_id", UUID.class), rs.getBoolean("commented")));
			String label = actor(actorId).label();
			String name = snippet(ev.title(), 60);
			String target = name.isEmpty() ? "an event" : name;
			notifyParticipants(parts, owner, actorId, EVENT_THREAD_COMMENT, eventLink(ev, eventId), commentId.toString(),
					p -> label + (p.commented()
							? " also commented on " + target + ", which you commented on."
							: " also commented on " + target + ", which you liked."));
			return null;
		}, null);
	}

	public long unreadCount(UUID userId) {
		Long n = db.queryForObject("""
				SELECT COUNT(*) FROM notification_logs
				WHERE user_id = :u AND channel = 'inapp' AND read_at IS NULL
				""", Map.of("u", userId), Long.class);
		return n == null ? 0 : n;
	}

	public int markAllRead(UUID userId) {
		return db.update("""
				UPDATE notification_logs SET read_at = NOW()
				WHERE user_id = :u AND channel = 'inapp' AND read_at IS NULL
				""", Map.of("u", userId));
	}
}

package za.vula.api.social;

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
import za.vula.api.repo.UserRepo;
import za.vula.api.service.NotifyService;

@Service
public class DmService {
	private final NamedParameterJdbcTemplate db;
	private final SocialService social;
	private final UserRepo users;
	private final NotifyService notify;

	public DmService(NamedParameterJdbcTemplate db, SocialService social, UserRepo users, NotifyService notify) {
		this.db = db;
		this.social = social;
		this.users = users;
		this.notify = notify;
	}

	public record StartThreadRequest(String handle) {}

	public record SendMessageRequest(String body, UUID sharedEventId, UUID sharedStoryEventId) {}

	public Map<String, Object> listThreads(UUID me) {
		social.ensureProfile(me);
		List<Map<String, Object>> rows = db.query("""
				SELECT
				  t.id,
				  t.status,
				  t.initiator_id,
				  t.updated_at,
				  peer.user_id AS peer_id,
				  peer.handle AS peer_handle,
				  peer.display_name AS peer_name,
				  peer.avatar_url AS peer_avatar,
				  (SELECT m.body FROM dm_messages m WHERE m.thread_id = t.id ORDER BY m.created_at DESC LIMIT 1) AS last_body,
				  (SELECT m.shared_event_id FROM dm_messages m WHERE m.thread_id = t.id ORDER BY m.created_at DESC LIMIT 1) AS last_shared_event_id,
				  (SELECT m.shared_story_event_id FROM dm_messages m WHERE m.thread_id = t.id ORDER BY m.created_at DESC LIMIT 1) AS last_shared_story_id,
				  (SELECT m.created_at FROM dm_messages m WHERE m.thread_id = t.id ORDER BY m.created_at DESC LIMIT 1) AS last_at,
				  (SELECT m.sender_id FROM dm_messages m WHERE m.thread_id = t.id ORDER BY m.created_at DESC LIMIT 1) AS last_sender_id,
				  (SELECT m.read_at FROM dm_messages m WHERE m.thread_id = t.id ORDER BY m.created_at DESC LIMIT 1) AS last_read_at,
				  (SELECT count(*) FROM dm_messages m WHERE m.thread_id = t.id AND m.sender_id <> :me AND m.read_at IS NULL) AS unread_count
				FROM dm_threads t
				JOIN user_profiles peer ON peer.user_id = CASE WHEN t.user_a_id = :me THEN t.user_b_id ELSE t.user_a_id END
				WHERE (t.user_a_id = :me OR t.user_b_id = :me)
				  AND t.status <> 'DECLINED'
				ORDER BY coalesce((SELECT max(m.created_at) FROM dm_messages m WHERE m.thread_id = t.id), t.updated_at) DESC
				LIMIT 100
				""",
				Map.of("me", me),
				(rs, rowNum) -> {
					String status = rs.getString("status");
					UUID initiator = rs.getObject("initiator_id", UUID.class);
					boolean isIncomingRequest = SocialPhasesRules.THREAD_REQUEST.equals(status) && !me.equals(initiator);
					String lastBody = rs.getString("last_body");
					if ((lastBody == null || lastBody.isBlank()) && (rs.getObject("last_shared_event_id") != null || rs.getObject("last_shared_story_id") != null)) {
						lastBody = rs.getObject("last_shared_story_id") != null ? "Shared a story" : "Shared an event";
					}
					Map<String, Object> m = new LinkedHashMap<>();
					m.put("id", rs.getObject("id", UUID.class));
					m.put("status", status);
					m.put("isIncomingRequest", isIncomingRequest);
					m.put("peer", Map.of(
							"userId", rs.getObject("peer_id", UUID.class),
							"handle", rs.getString("peer_handle"),
							"displayName", rs.getString("peer_name"),
							"avatarUrl", rs.getString("peer_avatar") == null ? "" : rs.getString("peer_avatar")));
					m.put("lastMessage", lastBody == null ? "" : lastBody);
					OffsetDateTime lastAt = rs.getObject("last_at", OffsetDateTime.class);
					OffsetDateTime updatedAt = rs.getObject("updated_at", OffsetDateTime.class);
					m.put("updatedAt", lastAt != null ? lastAt : updatedAt);
					m.put("unreadCount", rs.getLong("unread_count"));
					UUID lastSender = rs.getObject("last_sender_id", UUID.class);
					boolean lastMine = lastSender != null && me.equals(lastSender);
					m.put("lastMessageMine", lastMine);
					m.put("lastMessageTick", lastMine ? SocialPhasesRules.tickState(rs.getObject("last_read_at") != null) : null);
					return m;
				});

		List<Map<String, Object>> active = new ArrayList<>();
		List<Map<String, Object>> requests = new ArrayList<>();
		long totalUnread = 0;
		for (Map<String, Object> row : rows) {
			totalUnread += ((Number) row.get("unreadCount")).longValue();
			if (Boolean.TRUE.equals(row.get("isIncomingRequest"))) {
				requests.add(row);
			} else {
				active.add(row);
			}
		}
		return Map.of("active", active, "requests", requests, "unreadCount", totalUnread);
	}

	@Transactional
	public Map<String, Object> startOrFindThread(UUID me, String rawHandle) {
		social.ensureProfile(me);
		String handle = SocialRules.normalizeHandle(rawHandle);
		List<UUID> targets = db.queryForList(
				"SELECT user_id FROM user_profiles WHERE lower(handle) = lower(:h)",
				Map.of("h", handle),
				UUID.class);
		if (targets.isEmpty()) {
			throw ApiException.notFound("Profile not found");
		}
		UUID peerId = targets.get(0);
		UUID[] pair = SocialPhasesRules.orderedPair(me, peerId);

		List<Map<String, Object>> existing = db.queryForList(
				"SELECT id, status, initiator_id FROM dm_threads WHERE user_a_id = :a AND user_b_id = :b",
				Map.of("a", pair[0], "b", pair[1]));

		boolean friends = areMutualFriends(me, peerId);
		if (!existing.isEmpty()) {
			UUID threadId = (UUID) existing.get(0).get("id");
			String curStatus = (String) existing.get(0).get("status");
			if (friends && !SocialPhasesRules.THREAD_ACTIVE.equals(curStatus)) {
				db.update("UPDATE dm_threads SET status = 'ACTIVE', updated_at = NOW() WHERE id = :id", Map.of("id", threadId));
			} else if (SocialPhasesRules.THREAD_DECLINED.equals(curStatus)) {
				db.update("UPDATE dm_threads SET status = 'REQUEST', initiator_id = :me, updated_at = NOW() WHERE id = :id",
						Map.of("id", threadId, "me", me));
			}
			return getThread(me, threadId);
		}

		String initial = SocialPhasesRules.initialThreadStatus(friends);
		UUID id = db.queryForObject("""
				INSERT INTO dm_threads (user_a_id, user_b_id, status, initiator_id)
				VALUES (:a, :b, :status, :me)
				RETURNING id
				""",
				new MapSqlParameterSource("a", pair[0])
						.addValue("b", pair[1])
						.addValue("status", initial)
						.addValue("me", me),
				UUID.class);
		return getThread(me, id);
	}

	@Transactional
	public Map<String, Object> acceptRequest(UUID me, UUID threadId) {
		Map<String, Object> t = requireThreadMember(me, threadId);
		UUID initiator = (UUID) t.get("initiator_id");
		if (me.equals(initiator)) {
			throw ApiException.bad("Only the recipient can accept a message request.");
		}
		db.update("UPDATE dm_threads SET status = 'ACTIVE', updated_at = NOW() WHERE id = :id", Map.of("id", threadId));
		return getThread(me, threadId);
	}

	@Transactional
	public Map<String, Object> declineRequest(UUID me, UUID threadId) {
		Map<String, Object> t = requireThreadMember(me, threadId);
		UUID initiator = (UUID) t.get("initiator_id");
		if (me.equals(initiator)) {
			throw ApiException.bad("Only the recipient can decline a message request.");
		}
		db.update("UPDATE dm_threads SET status = 'DECLINED', updated_at = NOW() WHERE id = :id", Map.of("id", threadId));
		return Map.of("declined", true, "id", threadId);
	}

	@Transactional
	public Map<String, Object> getThread(UUID me, UUID threadId) {
		Map<String, Object> t = requireThreadMember(me, threadId);
		UUID userA = (UUID) t.get("user_a_id");
		UUID userB = (UUID) t.get("user_b_id");
		UUID peerId = me.equals(userA) ? userB : userA;
		String status = (String) t.get("status");
		UUID initiator = (UUID) t.get("initiator_id");

		// Mark incoming messages as read
		db.update("UPDATE dm_messages SET read_at = NOW() WHERE thread_id = :id AND sender_id <> :me AND read_at IS NULL",
				Map.of("id", threadId, "me", me));

		Map<String, Object> peer = db.queryForMap(
				"""
				SELECT user_id AS "userId", handle, display_name AS "displayName", avatar_url AS "avatarUrl" FROM user_profiles WHERE user_id = :p
				""",
				Map.of("p", peerId));

		List<Map<String, Object>> messages = db.query("""
				SELECT
				  m.id,
				  m.sender_id,
				  m.body,
				  m.created_at,
				  m.read_at,
				  m.shared_event_id,
				  m.shared_story_event_id,
				  sp.handle AS sender_handle,
				  sp.display_name AS sender_name,
				  e.slug AS event_slug,
				  e.title AS event_title,
				  e.venue_name AS event_venue,
				  e.start_date_time AS event_start,
				  e.banner_image_url AS event_banner
				FROM dm_messages m
				JOIN user_profiles sp ON sp.user_id = m.sender_id
				LEFT JOIN events e ON e.id = coalesce(m.shared_event_id, m.shared_story_event_id)
				WHERE m.thread_id = :tid
				ORDER BY m.created_at ASC
				LIMIT 150
				""",
				Map.of("tid", threadId),
				(rs, rowNum) -> {
					Map<String, Object> row = new LinkedHashMap<>();
					UUID senderId = rs.getObject("sender_id", UUID.class);
					row.put("id", rs.getObject("id", UUID.class));
					row.put("senderId", senderId);
					row.put("senderHandle", rs.getString("sender_handle"));
					row.put("senderName", rs.getString("sender_name"));
					row.put("isMine", me.equals(senderId));
					row.put("body", rs.getString("body"));
					row.put("createdAt", rs.getObject("created_at", OffsetDateTime.class));
					OffsetDateTime readAt = rs.getObject("read_at", OffsetDateTime.class);
					row.put("readAt", readAt);
					row.put("tickState", me.equals(senderId) ? SocialPhasesRules.tickState(readAt != null) : null);
					UUID evId = rs.getObject("shared_event_id", UUID.class);
					UUID storyId = rs.getObject("shared_story_event_id", UUID.class);
					if (evId != null || storyId != null) {
						Map<String, Object> card = new LinkedHashMap<>();
						card.put("id", evId != null ? evId : storyId);
						card.put("kind", storyId != null ? "story" : "event");
						card.put("slug", rs.getString("event_slug"));
						card.put("title", rs.getString("event_title"));
						card.put("venueName", rs.getString("event_venue"));
						card.put("startDateTime", rs.getObject("event_start", OffsetDateTime.class));
						card.put("bannerImageUrl", rs.getString("event_banner"));
						row.put("sharedEvent", card);
					}
					return row;
				});

		Map<String, Object> out = new LinkedHashMap<>();
		out.put("id", threadId);
		out.put("status", status);
		out.put("isIncomingRequest", SocialPhasesRules.THREAD_REQUEST.equals(status) && !me.equals(initiator));
		out.put("peer", peer);
		out.put("messages", messages);
		return out;
	}

	@Transactional
	public Map<String, Object> sendMessage(UUID me, UUID threadId, SendMessageRequest req) {
		Map<String, Object> t = requireThreadMember(me, threadId);
		String status = (String) t.get("status");
		if (SocialPhasesRules.THREAD_DECLINED.equals(status)) {
			throw ApiException.forbidden("This message request was declined.");
		}
		boolean hasShare = req.sharedEventId() != null || req.sharedStoryEventId() != null;
		String body = SocialPhasesRules.validateMessageBody(req.body(), hasShare);

		UUID msgId = db.queryForObject("""
				INSERT INTO dm_messages (thread_id, sender_id, body, shared_event_id, shared_story_event_id)
				VALUES (:tid, :me, :body, :evId, :storyId)
				RETURNING id
				""",
				new MapSqlParameterSource("tid", threadId)
						.addValue("me", me)
						.addValue("body", body)
						.addValue("evId", req.sharedEventId())
						.addValue("storyId", req.sharedStoryEventId()),
				UUID.class);

		db.update("UPDATE dm_threads SET updated_at = NOW() WHERE id = :id", Map.of("id", threadId));

		UUID peerId = me.equals(t.get("user_a_id")) ? (UUID) t.get("user_b_id") : (UUID) t.get("user_a_id");
		String myHandle = social.ensureProfile(me);
		users.findById(peerId).ifPresent(recipient -> {
			String preview = !body.isBlank() ? body : (req.sharedStoryEventId() != null ? "shared a story with you." : "shared an event with you.");
			notify.inApp(recipient, "social_dm", "@" + myHandle + ": " + preview);
		});
		social.recordMentions(me, "DM", msgId.toString(), body);

		return getThread(me, threadId);
	}

	private boolean areMutualFriends(UUID a, UUID b) {
		Integer count = db.queryForObject("""
				SELECT count(*) FROM user_follows f1
				JOIN user_follows f2 ON f2.follower_id = f1.following_id AND f2.following_id = f1.follower_id
				WHERE f1.follower_id = :a AND f1.following_id = :b
				  AND f1.status = 'ACCEPTED' AND f2.status = 'ACCEPTED'
				""",
				Map.of("a", a, "b", b),
				Integer.class);
		return count != null && count > 0;
	}

	private Map<String, Object> requireThreadMember(UUID me, UUID threadId) {
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT id, user_a_id, user_b_id, status, initiator_id FROM dm_threads WHERE id = :id",
				Map.of("id", threadId));
		if (rows.isEmpty()) throw ApiException.notFound("Conversation not found");
		Map<String, Object> t = rows.get(0);
		if (!me.equals(t.get("user_a_id")) && !me.equals(t.get("user_b_id"))) {
			throw ApiException.forbidden("You are not part of this conversation.");
		}
		return t;
	}

	/** Returns the signed-in user's active 24h note plus recent contacts/followed people with active 24h notes first. */
	public Map<String, Object> listNotes(UUID me) {
		social.ensureProfile(me);
		OffsetDateTime now = OffsetDateTime.now();

		Map<String, Object> myNote = db.queryForObject("""
				SELECT user_id, handle, display_name, avatar_url, thought_note, thought_updated_at
				FROM user_profiles
				WHERE user_id = :me
				""",
				Map.of("me", me),
				(rs, rowNum) -> {
					Map<String, Object> m = new LinkedHashMap<>();
					m.put("userId", rs.getObject("user_id", UUID.class));
					m.put("handle", rs.getString("handle"));
					m.put("displayName", rs.getString("display_name"));
					m.put("avatarUrl", rs.getString("avatar_url"));
					OffsetDateTime at = rs.getObject("thought_updated_at", OffsetDateTime.class);
					String active = SocialRules.activeThoughtNote(rs.getString("thought_note"), at, now);
					m.put("thoughtNote", active);
					m.put("thoughtUpdatedAt", active != null ? at : null);
					return m;
				});

		List<Map<String, Object>> contacts = db.query("""
				WITH peers AS (
				  SELECT
				    CASE WHEN t.user_a_id = :me THEN t.user_b_id ELSE t.user_a_id END AS peer_id,
				    t.id AS thread_id,
				    t.updated_at AS last_seen
				  FROM dm_threads t
				  WHERE (t.user_a_id = :me OR t.user_b_id = :me)
				    AND t.status = 'ACTIVE'
				  UNION ALL
				  SELECT
				    f.following_id AS peer_id,
				    NULL::uuid AS thread_id,
				    f.updated_at AS last_seen
				  FROM user_follows f
				  WHERE f.follower_id = :me
				    AND f.status = 'ACCEPTED'
				),
				dedup AS (
				  SELECT
				    peer_id,
				    (array_agg(thread_id ORDER BY thread_id NULLS LAST))[1] AS thread_id,
				    max(last_seen) AS last_seen
				  FROM peers
				  WHERE peer_id <> :me
				  GROUP BY peer_id
				)
				SELECT
				  p.user_id,
				  p.handle,
				  p.display_name,
				  p.avatar_url,
				  p.thought_note,
				  p.thought_updated_at,
				  d.thread_id
				FROM dedup d
				JOIN user_profiles p ON p.user_id = d.peer_id
				ORDER BY
				  CASE WHEN p.thought_note IS NOT NULL AND p.thought_note <> '' AND p.thought_updated_at >= NOW() - INTERVAL '24 hours' THEN 0 ELSE 1 END,
				  p.thought_updated_at DESC NULLS LAST,
				  d.last_seen DESC
				LIMIT 20
				""",
				Map.of("me", me),
				(rs, rowNum) -> {
					Map<String, Object> m = new LinkedHashMap<>();
					m.put("userId", rs.getObject("user_id", UUID.class));
					m.put("handle", rs.getString("handle"));
					m.put("displayName", rs.getString("display_name"));
					m.put("avatarUrl", rs.getString("avatar_url"));
					OffsetDateTime at = rs.getObject("thought_updated_at", OffsetDateTime.class);
					String active = SocialRules.activeThoughtNote(rs.getString("thought_note"), at, now);
					m.put("thoughtNote", active);
					m.put("thoughtUpdatedAt", active != null ? at : null);
					m.put("threadId", rs.getObject("thread_id", UUID.class));
					return m;
				});

		Map<String, Object> out = new LinkedHashMap<>();
		out.put("myNote", myNote);
		out.put("contacts", contacts);
		return out;
	}
}

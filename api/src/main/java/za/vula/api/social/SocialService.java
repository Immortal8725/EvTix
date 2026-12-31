package za.vula.api.social;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;
import za.vula.api.repo.UserRepo;
import za.vula.api.service.NotifyService;

@Service
public class SocialService {
	private final NamedParameterJdbcTemplate db;
	private final UserRepo users;
	private final NotifyService notify;

	public SocialService(NamedParameterJdbcTemplate db, UserRepo users, NotifyService notify) {
		this.db = db;
		this.users = users;
		this.notify = notify;
	}

	public record UpdateProfileRequest(
			String handle,
			String displayName,
			String bio,
			String avatarUrl,
			Boolean clearAvatar,
			String coverUrl,
			Boolean clearCover,
			String hometown,
			String workTitle,
			Boolean isPrivate,
			String attendanceVisibility) {}

	public record UpdateNoteRequest(String note) {}

	/** Ensures the given user has a row in user_profiles, generating a unique default handle if needed. */
	@Transactional
	public String ensureProfile(UUID userId) {
		List<String> existing = db.queryForList(
				"SELECT handle FROM user_profiles WHERE user_id = :id",
				Map.of("id", userId),
				String.class);
		if (!existing.isEmpty()) {
			return existing.get(0);
		}
		User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("Account not found"));
		String base = SocialRules.defaultHandleBase(u.getFirstName(), u.getLastName(), u.getEmail());
		String suffix = userId.toString().replace("-", "").substring(0, 6);
		String candidate = base + "_" + suffix;
		String displayName = SocialRules.defaultDisplayName(u.getFirstName(), u.getLastName(), candidate);

		for (int attempt = 0; attempt < 5; attempt++) {
			String tryHandle = attempt == 0 ? candidate : base + "_" + suffix + attempt;
			try {
				db.update("""
						INSERT INTO user_profiles (user_id, handle, display_name, bio, is_private)
						VALUES (:id, :handle, :displayName, '', FALSE)
						ON CONFLICT (user_id) DO NOTHING
						""",
						new MapSqlParameterSource("id", userId)
								.addValue("handle", tryHandle)
								.addValue("displayName", displayName));
				return db.queryForObject(
						"SELECT handle FROM user_profiles WHERE user_id = :id",
						Map.of("id", userId),
						String.class);
			} catch (DataIntegrityViolationException ignored) {
				// Handle collision; retry with numeric suffix.
			}
		}
		throw ApiException.conflict("Could not create a default handle. Please try again.");
	}

	@Transactional
	public Map<String, Object> myProfile(UUID userId) {
		String handle = ensureProfile(userId);
		Map<String, Object> profile = publicProfile(handle, userId);
		Integer pending = db.queryForObject(
				"SELECT count(*) FROM user_follows WHERE following_id = :id AND status = 'PENDING'",
				Map.of("id", userId),
				Integer.class);
		profile.put("pendingRequestCount", pending == null ? 0 : pending);
		return profile;
	}

	@Transactional
	public Map<String, Object> updateMyProfile(UUID userId, UpdateProfileRequest req) {
		ensureProfile(userId);
		Map<String, Object> current = db.queryForMap(
				"SELECT handle, display_name, bio, avatar_url, cover_url, hometown, work_title, is_private, attendance_visibility FROM user_profiles WHERE user_id = :id",
				Map.of("id", userId));

		String nextHandle = req.handle() != null ? SocialRules.validateHandle(req.handle()) : (String) current.get("handle");
		String nextDisplay = req.displayName() != null
				? SocialRules.validateDisplayName(req.displayName())
				: (String) current.get("display_name");
		String nextBio = req.bio() != null ? SocialRules.validateBio(req.bio()) : (String) current.get("bio");
		String nextAvatar = (String) current.get("avatar_url");
		if (Boolean.TRUE.equals(req.clearAvatar())) {
			nextAvatar = null;
		} else if (req.avatarUrl() != null) {
			nextAvatar = SocialRules.validateAvatarUrl(req.avatarUrl());
		}
		String nextCover = (String) current.get("cover_url");
		if (Boolean.TRUE.equals(req.clearCover())) {
			nextCover = null;
		} else if (req.coverUrl() != null) {
			nextCover = SocialRules.validateCoverUrl(req.coverUrl());
		}
		String nextHometown = req.hometown() != null
				? SocialRules.validateHometown(req.hometown())
				: (String) current.get("hometown");
		String nextWorkTitle = req.workTitle() != null
				? SocialRules.validateWorkTitle(req.workTitle())
				: (String) current.get("work_title");
		boolean wasPrivate = Boolean.TRUE.equals(current.get("is_private"));
		boolean nextPrivate = req.isPrivate() != null ? req.isPrivate() : wasPrivate;
		String nextVisibility = req.attendanceVisibility() != null
				? SocialPhasesRules.validateAttendanceVisibility(req.attendanceVisibility())
				: (String) current.getOrDefault("attendance_visibility", "FRIENDS");

		Integer taken = db.queryForObject(
				"SELECT count(*) FROM user_profiles WHERE lower(handle) = lower(:h) AND user_id <> :id",
				Map.of("h", nextHandle, "id", userId),
				Integer.class);
		if (taken != null && taken > 0) {
			throw ApiException.conflict("That @handle is already taken. Please try another.");
		}

		try {
			db.update("""
					UPDATE user_profiles
					SET handle = :handle,
					    display_name = :displayName,
					    bio = :bio,
					    avatar_url = :avatarUrl,
					    cover_url = :coverUrl,
					    hometown = :hometown,
					    work_title = :workTitle,
					    is_private = :isPrivate,
					    attendance_visibility = :attendanceVisibility,
					    updated_at = NOW()
					WHERE user_id = :id
					""",
					new MapSqlParameterSource("id", userId)
							.addValue("handle", nextHandle)
							.addValue("displayName", nextDisplay)
							.addValue("bio", nextBio)
							.addValue("avatarUrl", nextAvatar)
							.addValue("coverUrl", nextCover)
							.addValue("hometown", nextHometown)
							.addValue("workTitle", nextWorkTitle)
							.addValue("isPrivate", nextPrivate)
							.addValue("attendanceVisibility", nextVisibility));
		} catch (DataIntegrityViolationException e) {
			throw ApiException.conflict("That @handle is already taken. Please try another.");
		}

		// Switching from private to public automatically accepts pending follow requests.
		if (wasPrivate && !nextPrivate) {
			db.update("""
					UPDATE user_follows
					SET status = 'ACCEPTED', updated_at = NOW()
					WHERE following_id = :id AND status = 'PENDING'
					""",
					Map.of("id", userId));
		}

		return myProfile(userId);
	}

	public Map<String, Object> publicProfile(String rawHandle, UUID viewerId) {
		String handle = SocialRules.normalizeHandle(rawHandle);
		if (handle.isEmpty()) {
			throw ApiException.notFound("Profile not found");
		}
		List<Map<String, Object>> rows = db.query("""
				SELECT
				  p.user_id,
				  p.handle,
				  p.display_name,
				  p.bio,
				  p.avatar_url,
				  p.cover_url,
				  p.thought_note,
				  p.thought_updated_at,
				  p.hometown,
				  p.work_title,
				  p.is_private,
				  p.attendance_visibility,
				  p.created_at,
				  (SELECT count(*) FROM user_follows f WHERE f.following_id = p.user_id AND f.status = 'ACCEPTED') AS follower_count,
				  (SELECT count(*) FROM user_follows f WHERE f.follower_id = p.user_id AND f.status = 'ACCEPTED') AS following_count,
				  (SELECT count(*) FROM user_follows f1
				     JOIN user_follows f2 ON f2.follower_id = f1.following_id AND f2.following_id = f1.follower_id
				     WHERE f1.follower_id = p.user_id AND f1.status = 'ACCEPTED' AND f2.status = 'ACCEPTED') AS friend_count,
				  CASE WHEN CAST(:viewer AS UUID) IS NULL THEN 'NONE'
				       ELSE coalesce((SELECT f.status FROM user_follows f WHERE f.follower_id = CAST(:viewer AS UUID) AND f.following_id = p.user_id), 'NONE')
				  END AS outgoing_status,
				  CASE WHEN CAST(:viewer AS UUID) IS NULL THEN 'NONE'
				       ELSE coalesce((SELECT f.status FROM user_follows f WHERE f.follower_id = p.user_id AND f.following_id = CAST(:viewer AS UUID)), 'NONE')
				  END AS incoming_status
				FROM user_profiles p
				WHERE lower(p.handle) = lower(:handle)
				""",
				new MapSqlParameterSource("handle", handle).addValue("viewer", viewerId),
				(rs, rowNum) -> mapProfileRow(rs, viewerId));

		if (rows.isEmpty()) {
			throw ApiException.notFound("Profile not found");
		}
		return rows.get(0);
	}

	public Map<String, Object> searchPeople(String query, int limit, UUID viewerId) {
		return searchPeople(query, limit, viewerId, false);
	}

	public Map<String, Object> searchPeople(String query, int limit, UUID viewerId, boolean all) {
		Integer capped = all ? null : SocialRules.clampLimit(limit, 24, 50);
		String q = query == null ? "" : query.trim();
		if (q.startsWith("@")) {
			q = q.substring(1).trim();
		}
		String like = "%" + q.toLowerCase() + "%";
		String prefix = q.toLowerCase() + "%";

		List<Map<String, Object>> people = db.query("""
				SELECT
				  p.user_id,
				  p.handle,
				  p.display_name,
				  p.bio,
				  p.avatar_url,
				  p.cover_url,
				  p.thought_note,
				  p.thought_updated_at,
				  p.hometown,
				  p.work_title,
				  p.is_private,
				  p.attendance_visibility,
				  p.created_at,
				  (SELECT count(*) FROM user_follows f WHERE f.following_id = p.user_id AND f.status = 'ACCEPTED') AS follower_count,
				  (SELECT count(*) FROM user_follows f WHERE f.follower_id = p.user_id AND f.status = 'ACCEPTED') AS following_count,
				  0 AS friend_count,
				  CASE WHEN CAST(:viewer AS UUID) IS NULL THEN 'NONE'
				       ELSE coalesce((SELECT f.status FROM user_follows f WHERE f.follower_id = CAST(:viewer AS UUID) AND f.following_id = p.user_id), 'NONE')
				  END AS outgoing_status,
				  CASE WHEN CAST(:viewer AS UUID) IS NULL THEN 'NONE'
				       ELSE coalesce((SELECT f.status FROM user_follows f WHERE f.follower_id = p.user_id AND f.following_id = CAST(:viewer AS UUID)), 'NONE')
				  END AS incoming_status
				FROM user_profiles p
				WHERE (:q = '' OR lower(p.handle) LIKE :like OR lower(p.display_name) LIKE :like)
				ORDER BY
				  CASE
				    WHEN :q <> '' AND lower(p.handle) = lower(:q) THEN 0
				    WHEN :q <> '' AND lower(p.handle) LIKE :prefix THEN 1
				    WHEN :q <> '' AND lower(p.display_name) LIKE :prefix THEN 2
				    ELSE 3
				  END,
				  follower_count DESC,
				  p.created_at DESC
				LIMIT CAST(:limit AS INTEGER)
				""",
				new MapSqlParameterSource("q", q)
						.addValue("like", like)
						.addValue("prefix", prefix)
						.addValue("viewer", viewerId)
						.addValue("limit", capped, java.sql.Types.INTEGER),
				(rs, rowNum) -> mapProfileRow(rs, viewerId));

		return Map.of("people", people, "query", q);
	}

	@Transactional
	public Map<String, Object> follow(UUID actorId, String rawHandle) {
		String actorHandle = ensureProfile(actorId);
		Map<String, Object> target = findTargetByHandle(rawHandle);
		UUID targetId = (UUID) target.get("user_id");
		if (actorId.equals(targetId)) {
			throw ApiException.bad("You cannot follow yourself.");
		}
		boolean targetPrivate = Boolean.TRUE.equals(target.get("is_private"));
		List<String> existing = db.queryForList(
				"SELECT status FROM user_follows WHERE follower_id = :a AND following_id = :t",
				Map.of("a", actorId, "t", targetId),
				String.class);
		String previous = existing.isEmpty() ? null : existing.get(0);
		String nextStatus = SocialRules.initialFollowStatus(targetPrivate, previous);

		db.update("""
				INSERT INTO user_follows (follower_id, following_id, status, created_at, updated_at)
				VALUES (:a, :t, :status, NOW(), NOW())
				ON CONFLICT (follower_id, following_id)
				DO UPDATE SET status = EXCLUDED.status, updated_at = NOW()
				""",
				new MapSqlParameterSource("a", actorId).addValue("t", targetId).addValue("status", nextStatus));

		if (previous == null) {
			users.findById(targetId).ifPresent(targetUser -> {
				String actorName = db.queryForObject(
						"SELECT display_name FROM user_profiles WHERE user_id = :a",
						Map.of("a", actorId),
						String.class);
				String label = actorName != null && !actorName.isBlank() ? actorName + " (@" + actorHandle + ")" : "@" + actorHandle;
				if (SocialRules.STATUS_PENDING.equals(nextStatus)) {
					notify.inApp(targetUser, "social_follow_request", label + " requested to follow you.");
				} else {
					notify.inApp(targetUser, "social_follow", label + " started following you.");
				}
			});
		}

		return relationshipSummary((String) target.get("handle"), actorId);
	}

	@Transactional
	public Map<String, Object> unfollow(UUID actorId, String rawHandle) {
		Map<String, Object> target = findTargetByHandle(rawHandle);
		UUID targetId = (UUID) target.get("user_id");
		db.update(
				"DELETE FROM user_follows WHERE follower_id = :a AND following_id = :t",
				Map.of("a", actorId, "t", targetId));
		return relationshipSummary((String) target.get("handle"), actorId);
	}

	public Map<String, Object> followRequests(UUID userId) {
		ensureProfile(userId);
		List<Map<String, Object>> requests = db.query("""
				SELECT
				  p.user_id,
				  p.handle,
				  p.display_name,
				  p.bio,
				  p.avatar_url,
				  p.cover_url,
				  p.thought_note,
				  p.thought_updated_at,
				  p.hometown,
				  p.work_title,
				  p.is_private,
				  f.created_at AS requested_at,
				  coalesce((SELECT outf.status FROM user_follows outf WHERE outf.follower_id = :me AND outf.following_id = p.user_id), 'NONE') AS outgoing_status
				FROM user_follows f
				JOIN user_profiles p ON p.user_id = f.follower_id
				WHERE f.following_id = :me AND f.status = 'PENDING'
				ORDER BY f.created_at DESC
				LIMIT 100
				""",
				Map.of("me", userId),
				(rs, rowNum) -> {
					Map<String, Object> row = new LinkedHashMap<>();
					row.put("userId", rs.getObject("user_id", UUID.class));
					row.put("handle", rs.getString("handle"));
					row.put("displayName", rs.getString("display_name"));
					row.put("bio", rs.getString("bio"));
					row.put("avatarUrl", rs.getString("avatar_url"));
					row.put("isPrivate", rs.getBoolean("is_private"));
					row.put("followStatus", rs.getString("outgoing_status"));
					OffsetDateTime at = rs.getObject("requested_at", OffsetDateTime.class);
					row.put("createdAt", at);
					return row;
				});
		return Map.of("requests", requests);
	}

	public Map<String, Object> followNotifications(UUID userId) {
		ensureProfile(userId);
		List<Map<String, Object>> followers = db.query("""
				SELECT
				  p.user_id,
				  p.handle,
				  p.display_name,
				  p.avatar_url,
				  p.cover_url,
				  p.thought_note,
				  p.thought_updated_at,
				  p.hometown,
				  p.work_title,
				  p.is_private,
				  f.updated_at AS followed_at,
				  coalesce((SELECT outf.status FROM user_follows outf WHERE outf.follower_id = :me AND outf.following_id = p.user_id), 'NONE') AS outgoing_status
				FROM user_follows f
				JOIN user_profiles p ON p.user_id = f.follower_id
				WHERE f.following_id = :me AND f.status = 'ACCEPTED'
				ORDER BY f.updated_at DESC
				""",
				Map.of("me", userId),
				(rs, rowNum) -> {
					String outgoing = rs.getString("outgoing_status");
					Map<String, Object> row = new LinkedHashMap<>();
					row.put("userId", rs.getObject("user_id", UUID.class));
					row.put("handle", rs.getString("handle"));
					row.put("displayName", rs.getString("display_name"));
					row.put("avatarUrl", rs.getString("avatar_url"));
					row.put("isPrivate", rs.getBoolean("is_private"));
					row.put("followStatus", outgoing);
					row.put("isFriend", SocialRules.isFriend(outgoing, SocialRules.STATUS_ACCEPTED));
					OffsetDateTime at = rs.getObject("followed_at", OffsetDateTime.class);
					row.put("createdAt", at);
					return row;
				});
		return Map.of("followers", followers);
	}

	@Transactional
	public Map<String, Object> acceptRequest(UUID userId, UUID followerId) {
		int updated = db.update("""
				UPDATE user_follows
				SET status = 'ACCEPTED', updated_at = NOW()
				WHERE follower_id = :follower AND following_id = :me AND status = 'PENDING'
				""",
				Map.of("follower", followerId, "me", userId));
		if (updated == 0) {
			throw ApiException.notFound("Follow request not found");
		}
		String myHandle = ensureProfile(userId);
		users.findById(followerId).ifPresent(requester -> {
			String myName = db.queryForObject(
					"SELECT display_name FROM user_profiles WHERE user_id = :me",
					Map.of("me", userId),
					String.class);
			String label = myName != null && !myName.isBlank() ? myName + " (@" + myHandle + ")" : "@" + myHandle;
			notify.inApp(requester, "social_follow_accepted", label + " accepted your follow request.");
		});

		List<String> outgoing = db.queryForList(
				"SELECT status FROM user_follows WHERE follower_id = :me AND following_id = :follower",
				Map.of("me", userId, "follower", followerId),
				String.class);
		boolean isFriend = !outgoing.isEmpty() && SocialRules.STATUS_ACCEPTED.equals(outgoing.get(0));
		return Map.of("accepted", true, "followerId", followerId, "isFriend", isFriend);
	}

	@Transactional
	public Map<String, Object> declineRequest(UUID userId, UUID followerId) {
		int removed = db.update("""
				DELETE FROM user_follows
				WHERE follower_id = :follower AND following_id = :me AND status = 'PENDING'
				""",
				Map.of("follower", followerId, "me", userId));
		if (removed == 0) {
			throw ApiException.notFound("Follow request not found");
		}
		return Map.of("declined", true, "followerId", followerId);
	}

	public Map<String, Object> followers(String rawHandle, UUID viewerId, int limit) {
		return connectionList(rawHandle, viewerId, limit, true);
	}

	public Map<String, Object> following(String rawHandle, UUID viewerId, int limit) {
		return connectionList(rawHandle, viewerId, limit, false);
	}

	private Map<String, Object> connectionList(String rawHandle, UUID viewerId, int limit, boolean listFollowers) {
		int capped = SocialRules.clampLimit(limit, 50, 100);
		Map<String, Object> profile = publicProfile(rawHandle, viewerId);
		UUID targetId = (UUID) profile.get("userId");
		boolean isPrivate = Boolean.TRUE.equals(profile.get("isPrivate"));
		boolean isSelf = Boolean.TRUE.equals(profile.get("isSelf"));
		String followStatus = (String) profile.get("followStatus");
		long total = ((Number) profile.get(listFollowers ? "followerCount" : "followingCount")).longValue();

		if (!SocialRules.canViewPrivateLists(isPrivate, isSelf, followStatus)) {
			return Map.of("privateAccount", true, "users", List.of(), "total", total);
		}

		String joinClause = listFollowers
				? "JOIN user_follows rel ON rel.follower_id = p.user_id AND rel.following_id = :target AND rel.status = 'ACCEPTED'"
				: "JOIN user_follows rel ON rel.following_id = p.user_id AND rel.follower_id = :target AND rel.status = 'ACCEPTED'";

		List<Map<String, Object>> usersList = db.query("""
				SELECT
				  p.user_id,
				  p.handle,
				  p.display_name,
				  p.bio,
				  p.avatar_url,
				  p.cover_url,
				  p.thought_note,
				  p.thought_updated_at,
				  p.hometown,
				  p.work_title,
				  p.is_private,
				  p.attendance_visibility,
				  p.created_at,
				  (SELECT count(*) FROM user_follows f WHERE f.following_id = p.user_id AND f.status = 'ACCEPTED') AS follower_count,
				  (SELECT count(*) FROM user_follows f WHERE f.follower_id = p.user_id AND f.status = 'ACCEPTED') AS following_count,
				  0 AS friend_count,
				  CASE WHEN CAST(:viewer AS UUID) IS NULL THEN 'NONE'
				       ELSE coalesce((SELECT f.status FROM user_follows f WHERE f.follower_id = CAST(:viewer AS UUID) AND f.following_id = p.user_id), 'NONE')
				  END AS outgoing_status,
				  CASE WHEN CAST(:viewer AS UUID) IS NULL THEN 'NONE'
				       ELSE coalesce((SELECT f.status FROM user_follows f WHERE f.follower_id = p.user_id AND f.following_id = CAST(:viewer AS UUID)), 'NONE')
				  END AS incoming_status
				FROM user_profiles p
				""" + joinClause + """
				 ORDER BY rel.created_at DESC
				LIMIT :limit
				""",
				new MapSqlParameterSource("target", targetId)
						.addValue("viewer", viewerId)
						.addValue("limit", capped),
				(rs, rowNum) -> mapProfileRow(rs, viewerId));

		return Map.of("privateAccount", false, "users", usersList, "total", total);
	}

	private Map<String, Object> findTargetByHandle(String rawHandle) {
		String handle = SocialRules.normalizeHandle(rawHandle);
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT user_id, handle, is_private FROM user_profiles WHERE lower(handle) = lower(:h)",
				Map.of("h", handle));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Profile not found");
		}
		return rows.get(0);
	}

	private Map<String, Object> relationshipSummary(String handle, UUID viewerId) {
		Map<String, Object> profile = publicProfile(handle, viewerId);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("handle", profile.get("handle"));
		out.put("followStatus", profile.get("followStatus"));
		out.put("followsYou", profile.get("followsYou"));
		out.put("isFriend", profile.get("isFriend"));
		out.put("followerCount", profile.get("followerCount"));
		out.put("followingCount", profile.get("followingCount"));
		return out;
	}

	private static Map<String, Object> mapProfileRow(ResultSet rs, UUID viewerId) throws SQLException {
		UUID userId = rs.getObject("user_id", UUID.class);
		boolean isSelf = viewerId != null && viewerId.equals(userId);
		boolean isPrivate = rs.getBoolean("is_private");
		String outgoing = rs.getString("outgoing_status");
		String incoming = rs.getString("incoming_status");
		boolean followsYou = SocialRules.STATUS_ACCEPTED.equals(incoming);
		boolean isFriend = SocialRules.isFriend(outgoing, incoming);

		Map<String, Object> m = new LinkedHashMap<>();
		m.put("userId", userId);
		m.put("handle", rs.getString("handle"));
		m.put("displayName", rs.getString("display_name"));
		m.put("bio", rs.getString("bio"));
		m.put("avatarUrl", rs.getString("avatar_url"));
		m.put("coverUrl", rs.getString("cover_url"));
		OffsetDateTime thoughtAt = rs.getObject("thought_updated_at", OffsetDateTime.class);
		String activeNote = SocialRules.activeThoughtNote(rs.getString("thought_note"), thoughtAt, OffsetDateTime.now());
		m.put("thoughtNote", activeNote);
		m.put("thoughtUpdatedAt", activeNote != null ? thoughtAt : null);
		m.put("hometown", rs.getString("hometown"));
		m.put("workTitle", rs.getString("work_title"));
		m.put("isPrivate", isPrivate);
		m.put("attendanceVisibility", rs.getString("attendance_visibility"));
		m.put("followerCount", rs.getLong("follower_count"));
		m.put("followingCount", rs.getLong("following_count"));
		m.put("friendCount", rs.getLong("friend_count"));
		m.put("followStatus", outgoing);
		m.put("followsYou", followsYou);
		m.put("isFriend", isFriend);
		m.put("isSelf", isSelf);
		m.put("canViewDetails", SocialRules.canViewPrivateLists(isPrivate, isSelf, outgoing));
		return m;
	}

	/** Parses @handle mentions from text, stores valid mentions in user_mentions, and creates in-app alerts. */
	@Transactional
	public void recordMentions(UUID authorId, String sourceType, String sourceId, String text) {
		List<String> handles = SocialPhasesRules.extractMentions(text);
		if (handles.isEmpty()) return;
		String authorHandle = ensureProfile(authorId);
		for (String h : handles) {
			List<UUID> ids = db.queryForList(
					"SELECT user_id FROM user_profiles WHERE lower(handle) = lower(:h)",
					Map.of("h", h),
					UUID.class);
			if (ids.isEmpty()) continue;
			UUID targetId = ids.get(0);
			if (targetId.equals(authorId)) continue;
			db.update("""
					INSERT INTO user_mentions (author_id, mentioned_user_id, source_type, source_id)
					VALUES (:author, :target, :stype, :sid)
					""",
					Map.of("author", authorId, "target", targetId, "stype", sourceType, "sid", sourceId));
			users.findById(targetId).ifPresent(targetUser ->
					notify.inApp(targetUser, "social_mention", "@" + authorHandle + " mentioned you."));
		}
	}

	public Map<String, Object> socialNotifications(UUID userId) {
		ensureProfile(userId);
		List<Map<String, Object>> mentions = db.query("""
				SELECT
				  m.id,
				  m.source_type,
				  m.source_id,
				  m.created_at,
				  p.user_id AS author_id,
				  p.handle AS author_handle,
				  p.display_name AS author_name,
				  p.avatar_url AS author_avatar
				FROM user_mentions m
				JOIN user_profiles p ON p.user_id = m.author_id
				WHERE m.mentioned_user_id = :me
				ORDER BY m.created_at DESC
				""",
				Map.of("me", userId),
				(rs, rowNum) -> {
					Map<String, Object> row = new LinkedHashMap<>();
					row.put("id", rs.getObject("id", UUID.class));
					row.put("sourceType", rs.getString("source_type"));
					row.put("sourceId", rs.getString("source_id"));
					row.put("createdAt", rs.getObject("created_at", OffsetDateTime.class));
					row.put("authorHandle", rs.getString("author_handle"));
					row.put("authorName", rs.getString("author_name"));
					row.put("authorAvatar", rs.getString("author_avatar"));
					return row;
				});
		List<Map<String, Object>> reactions = db.query("""
				SELECT
				  r.post_id,
				  r.emoji,
				  r.created_at,
				  left(coalesce(sp.caption, ''), 80) AS post_snippet,
				  p.handle AS actor_handle,
				  p.display_name AS actor_name,
				  p.avatar_url AS actor_avatar
				FROM social_post_reactions r
				JOIN social_posts sp ON sp.id = r.post_id
				JOIN user_profiles p ON p.user_id = r.user_id
				WHERE sp.author_user_id = :me
				  AND r.user_id <> :me
				ORDER BY r.created_at DESC
				""",
				Map.of("me", userId),
				(rs, rowNum) -> {
					Map<String, Object> row = new LinkedHashMap<>();
					row.put("postId", rs.getObject("post_id", UUID.class));
					row.put("emoji", rs.getString("emoji"));
					row.put("postSnippet", rs.getString("post_snippet"));
					row.put("actorHandle", rs.getString("actor_handle"));
					row.put("actorName", rs.getString("actor_name"));
					row.put("actorAvatar", rs.getString("actor_avatar"));
					row.put("createdAt", rs.getObject("created_at", OffsetDateTime.class));
					return row;
				});

		List<Map<String, Object>> comments = db.query("""
				SELECT
				  c.id,
				  c.post_id,
				  left(coalesce(c.body, ''), 120) AS comment_snippet,
				  left(coalesce(sp.caption, ''), 80) AS post_snippet,
				  c.created_at,
				  p.handle AS actor_handle,
				  p.display_name AS actor_name,
				  p.avatar_url AS actor_avatar
				FROM social_post_comments c
				JOIN social_posts sp ON sp.id = c.post_id
				JOIN user_profiles p ON p.user_id = c.author_user_id
				WHERE sp.author_user_id = :me
				  AND c.author_user_id <> :me
				ORDER BY c.created_at DESC
				""",
				Map.of("me", userId),
				(rs, rowNum) -> {
					Map<String, Object> row = new LinkedHashMap<>();
					row.put("id", rs.getObject("id", UUID.class));
					row.put("postId", rs.getObject("post_id", UUID.class));
					row.put("commentSnippet", rs.getString("comment_snippet"));
					row.put("postSnippet", rs.getString("post_snippet"));
					row.put("actorHandle", rs.getString("actor_handle"));
					row.put("actorName", rs.getString("actor_name"));
					row.put("actorAvatar", rs.getString("actor_avatar"));
					row.put("createdAt", rs.getObject("created_at", OffsetDateTime.class));
					return row;
				});

		Map<String, Object> out = new LinkedHashMap<>();
		out.put("mentions", mentions);
		out.put("reactions", reactions);
		out.put("comments", comments);
		return out;
	}

	/** Sets or clears the signed-in user's 24-hour thought note (up to 60 characters). */
	@Transactional
	public Map<String, Object> updateThoughtNote(UUID userId, String rawNote) {
		ensureProfile(userId);
		String validated = SocialRules.validateThoughtNote(rawNote);
		if (validated == null) {
			db.update(
					"UPDATE user_profiles SET thought_note = NULL, thought_updated_at = NULL, updated_at = NOW() WHERE user_id = :id",
					Map.of("id", userId));
			Map<String, Object> cleared = new LinkedHashMap<>();
			cleared.put("thoughtNote", null);
			cleared.put("thoughtUpdatedAt", null);
			return cleared;
		}
		OffsetDateTime now = OffsetDateTime.now();
		db.update(
				"UPDATE user_profiles SET thought_note = :note, thought_updated_at = :at, updated_at = NOW() WHERE user_id = :id",
				new MapSqlParameterSource("id", userId).addValue("note", validated).addValue("at", now));
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("thoughtNote", validated);
		out.put("thoughtUpdatedAt", now);
		return out;
	}
}

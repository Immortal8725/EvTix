package za.vula.api.social;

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

@Service
public class CommunityService {
	private final NamedParameterJdbcTemplate db;
	private final SocialService social;

	public CommunityService(NamedParameterJdbcTemplate db, SocialService social) {
		this.db = db;
		this.social = social;
	}

	public record CreateCommunityRequest(String name, String category, String city, String description) {}
	public record CreatePostRequest(String body, UUID eventId) {}
	public record CloseFriendRequest(String handle, UUID friendId) {}

	public Map<String, Object> listCommunities(String category, String query, UUID viewerId) {
		String cat = category == null ? "" : category.trim().toUpperCase();
		String q = query == null ? "" : query.trim().toLowerCase();
		String like = "%" + q + "%";

		List<Map<String, Object>> rows = db.query("""
				SELECT
				  c.id,
				  c.slug,
				  c.name,
				  c.category,
				  c.city,
				  c.description,
				  c.created_at,
				  (SELECT count(*) FROM community_members m WHERE m.community_id = c.id) AS member_count,
				  (SELECT count(*) FROM community_posts p WHERE p.community_id = c.id) AS post_count,
				  CASE WHEN CAST(:viewer AS UUID) IS NULL THEN FALSE
				       ELSE EXISTS(SELECT 1 FROM community_members m WHERE m.community_id = c.id AND m.user_id = CAST(:viewer AS UUID))
				  END AS joined
				FROM communities c
				WHERE (:cat = '' OR c.category = :cat)
				  AND (:q = '' OR lower(c.name) LIKE :like OR lower(c.city) LIKE :like OR lower(c.description) LIKE :like)
				ORDER BY joined DESC, member_count DESC, c.created_at DESC
				LIMIT 50
				""",
				new MapSqlParameterSource("cat", cat)
						.addValue("q", q)
						.addValue("like", like)
						.addValue("viewer", viewerId),
				(rs, rowNum) -> {
					Map<String, Object> m = new LinkedHashMap<>();
					m.put("id", rs.getObject("id", UUID.class));
					m.put("slug", rs.getString("slug"));
					m.put("name", rs.getString("name"));
					m.put("category", rs.getString("category"));
					m.put("city", rs.getString("city"));
					m.put("description", rs.getString("description"));
					m.put("memberCount", rs.getLong("member_count"));
					m.put("postCount", rs.getLong("post_count"));
					m.put("joined", rs.getBoolean("joined"));
					return m;
				});
		return Map.of("communities", rows);
	}

	@Transactional
	public Map<String, Object> createCommunity(UUID me, CreateCommunityRequest req) {
		social.ensureProfile(me);
		String name = SocialPhasesRules.validateCommunityName(req.name());
		String category = SocialPhasesRules.validateCommunityCategory(req.category());
		String city = req.city() == null ? "" : req.city().trim();
		if (city.length() > 64) city = city.substring(0, 64);
		String desc = req.description() == null ? "" : req.description().trim();
		if (desc.length() > 280) throw ApiException.bad("Description must be 280 characters or fewer.");

		String baseSlug = SocialPhasesRules.slugifyCommunity(name);
		UUID id = null;
		String finalSlug = baseSlug;
		for (int attempt = 0; attempt < 5; attempt++) {
			finalSlug = attempt == 0 ? baseSlug : baseSlug + "-" + (attempt + 1);
			try {
				id = db.queryForObject("""
						INSERT INTO communities (slug, name, category, city, description, creator_id)
						VALUES (:slug, :name, :cat, :city, :desc, :me)
						RETURNING id
						""",
						new MapSqlParameterSource("slug", finalSlug)
								.addValue("name", name)
								.addValue("cat", category)
								.addValue("city", city)
								.addValue("desc", desc)
								.addValue("me", me),
						UUID.class);
				break;
			} catch (DataIntegrityViolationException ignored) {
				// Slug collision; retry
			}
		}
		if (id == null) throw ApiException.conflict("That club name is already in use. Please try another.");

		db.update("INSERT INTO community_members (community_id, user_id, role) VALUES (:cid, :me, 'OWNER') ON CONFLICT DO NOTHING",
				Map.of("cid", id, "me", me));
		return getCommunity(finalSlug, me);
	}

	public Map<String, Object> getCommunity(String slug, UUID viewerId) {
		List<Map<String, Object>> rows = db.query("""
				SELECT
				  c.id,
				  c.slug,
				  c.name,
				  c.category,
				  c.city,
				  c.description,
				  c.created_at,
				  (SELECT count(*) FROM community_members m WHERE m.community_id = c.id) AS member_count,
				  (SELECT count(*) FROM community_posts p WHERE p.community_id = c.id) AS post_count,
				  CASE WHEN CAST(:viewer AS UUID) IS NULL THEN FALSE
				       ELSE EXISTS(SELECT 1 FROM community_members m WHERE m.community_id = c.id AND m.user_id = CAST(:viewer AS UUID))
				  END AS joined
				FROM communities c
				WHERE lower(c.slug) = lower(:slug)
				""",
				new MapSqlParameterSource("slug", slug == null ? "" : slug.trim()).addValue("viewer", viewerId),
				(rs, rowNum) -> {
					Map<String, Object> m = new LinkedHashMap<>();
					m.put("id", rs.getObject("id", UUID.class));
					m.put("slug", rs.getString("slug"));
					m.put("name", rs.getString("name"));
					m.put("category", rs.getString("category"));
					m.put("city", rs.getString("city"));
					m.put("description", rs.getString("description"));
					m.put("memberCount", rs.getLong("member_count"));
					m.put("postCount", rs.getLong("post_count"));
					m.put("joined", rs.getBoolean("joined"));
					return m;
				});
		if (rows.isEmpty()) throw ApiException.notFound("Community not found");
		return rows.get(0);
	}

	@Transactional
	public Map<String, Object> join(UUID me, String slug) {
		social.ensureProfile(me);
		Map<String, Object> c = getCommunity(slug, me);
		UUID cid = (UUID) c.get("id");
		db.update("INSERT INTO community_members (community_id, user_id, role) VALUES (:cid, :me, 'MEMBER') ON CONFLICT DO NOTHING",
				Map.of("cid", cid, "me", me));
		return getCommunity(slug, me);
	}

	@Transactional
	public Map<String, Object> leave(UUID me, String slug) {
		Map<String, Object> c = getCommunity(slug, me);
		UUID cid = (UUID) c.get("id");
		db.update("DELETE FROM community_members WHERE community_id = :cid AND user_id = :me",
				Map.of("cid", cid, "me", me));
		return getCommunity(slug, me);
	}

	public Map<String, Object> listPosts(String slug, UUID viewerId) {
		Map<String, Object> c = getCommunity(slug, viewerId);
		UUID cid = (UUID) c.get("id");
		List<Map<String, Object>> posts = db.query("""
				SELECT
				  p.id,
				  p.body,
				  p.created_at,
				  p.event_id,
				  ap.user_id AS author_id,
				  ap.handle AS author_handle,
				  ap.display_name AS author_name,
				  ap.avatar_url AS author_avatar,
				  e.slug AS event_slug,
				  e.title AS event_title,
				  e.venue_name AS event_venue,
				  e.start_date_time AS event_start
				FROM community_posts p
				JOIN user_profiles ap ON ap.user_id = p.author_id
				LEFT JOIN events e ON e.id = p.event_id
				WHERE p.community_id = :cid
				ORDER BY p.created_at DESC
				LIMIT 60
				""",
				Map.of("cid", cid),
				(rs, rowNum) -> {
					Map<String, Object> row = new LinkedHashMap<>();
					row.put("id", rs.getObject("id", UUID.class));
					row.put("body", rs.getString("body"));
					row.put("createdAt", rs.getObject("created_at", OffsetDateTime.class));
					row.put("author", Map.of(
							"userId", rs.getObject("author_id", UUID.class),
							"handle", rs.getString("author_handle"),
							"displayName", rs.getString("author_name"),
							"avatarUrl", rs.getString("author_avatar") == null ? "" : rs.getString("author_avatar")));
					UUID evId = rs.getObject("event_id", UUID.class);
					if (evId != null) {
						Map<String, Object> ev = new LinkedHashMap<>();
						ev.put("id", evId);
						ev.put("slug", rs.getString("event_slug"));
						ev.put("title", rs.getString("event_title"));
						ev.put("venueName", rs.getString("event_venue"));
						ev.put("startDateTime", rs.getObject("event_start", OffsetDateTime.class));
						row.put("event", ev);
					}
					return row;
				});
		return Map.of("posts", posts);
	}

	@Transactional
	public Map<String, Object> createPost(UUID me, String slug, CreatePostRequest req) {
		social.ensureProfile(me);
		Map<String, Object> c = getCommunity(slug, me);
		UUID cid = (UUID) c.get("id");
		String body = SocialPhasesRules.validateMessageBody(req.body(), false);

		// Auto-join on posting so members can participate smoothly.
		db.update("INSERT INTO community_members (community_id, user_id, role) VALUES (:cid, :me, 'MEMBER') ON CONFLICT DO NOTHING",
				Map.of("cid", cid, "me", me));

		UUID postId = db.queryForObject("""
				INSERT INTO community_posts (community_id, author_id, body, event_id)
				VALUES (:cid, :me, :body, :evId)
				RETURNING id
				""",
				new MapSqlParameterSource("cid", cid).addValue("me", me).addValue("body", body).addValue("evId", req.eventId()),
				UUID.class);

		social.recordMentions(me, "COMMUNITY_POST", postId.toString(), body);
		return listPosts(slug, me);
	}

	// ---- Close Friends ----

	public Map<String, Object> closeFriends(UUID me) {
		social.ensureProfile(me);
		String visibility = db.queryForObject(
				"SELECT attendance_visibility FROM user_profiles WHERE user_id = :me",
				Map.of("me", me),
				String.class);

		List<Map<String, Object>> mutuals = db.query("""
				SELECT
				  p.user_id,
				  p.handle,
				  p.display_name,
				  p.avatar_url,
				  EXISTS(SELECT 1 FROM close_friends cf WHERE cf.owner_id = :me AND cf.friend_id = p.user_id) AS is_close
				FROM user_follows f1
				JOIN user_follows f2 ON f2.follower_id = f1.following_id AND f2.following_id = f1.follower_id
				JOIN user_profiles p ON p.user_id = f1.following_id
				WHERE f1.follower_id = :me AND f1.status = 'ACCEPTED' AND f2.status = 'ACCEPTED'
				ORDER BY is_close DESC, p.display_name ASC
				LIMIT 200
				""",
				Map.of("me", me),
				(rs, rowNum) -> {
					Map<String, Object> m = new LinkedHashMap<>();
					m.put("userId", rs.getObject("user_id", UUID.class));
					m.put("handle", rs.getString("handle"));
					m.put("displayName", rs.getString("display_name"));
					m.put("avatarUrl", rs.getString("avatar_url"));
					m.put("isCloseFriend", rs.getBoolean("is_close"));
					return m;
				});

		List<Map<String, Object>> closeList = mutuals.stream()
				.filter(m -> Boolean.TRUE.equals(m.get("isCloseFriend")))
				.toList();

		return Map.of(
				"attendanceVisibility", visibility == null ? "FRIENDS" : visibility,
				"closeFriends", closeList,
				"mutualFriends", mutuals);
	}

	@Transactional
	public Map<String, Object> addCloseFriend(UUID me, CloseFriendRequest req) {
		social.ensureProfile(me);
		UUID friendId = req.friendId();
		if (friendId == null && req.handle() != null) {
			List<UUID> ids = db.queryForList(
					"SELECT user_id FROM user_profiles WHERE lower(handle) = lower(:h)",
					Map.of("h", SocialRules.normalizeHandle(req.handle())),
					UUID.class);
			if (ids.isEmpty()) throw ApiException.notFound("Profile not found");
			friendId = ids.get(0);
		}
		if (friendId == null || friendId.equals(me)) {
			throw ApiException.bad("Choose a mutual friend to add to Close Friends.");
		}
		Integer mutual = db.queryForObject("""
				SELECT count(*) FROM user_follows f1
				JOIN user_follows f2 ON f2.follower_id = f1.following_id AND f2.following_id = f1.follower_id
				WHERE f1.follower_id = :me AND f1.following_id = :f AND f1.status = 'ACCEPTED' AND f2.status = 'ACCEPTED'
				""",
				Map.of("me", me, "f", friendId),
				Integer.class);
		if (mutual == null || mutual == 0) {
			throw ApiException.bad("You can only add mutual friends to Close Friends.");
		}
		db.update("INSERT INTO close_friends (owner_id, friend_id) VALUES (:me, :f) ON CONFLICT DO NOTHING",
				Map.of("me", me, "f", friendId));
		return closeFriends(me);
	}

	@Transactional
	public Map<String, Object> removeCloseFriend(UUID me, UUID friendId) {
		db.update("DELETE FROM close_friends WHERE owner_id = :me AND friend_id = :f",
				Map.of("me", me, "f", friendId));
		return closeFriends(me);
	}
}

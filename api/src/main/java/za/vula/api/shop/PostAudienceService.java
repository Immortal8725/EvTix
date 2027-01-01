package za.vula.api.shop;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;

/** Audience of posts, the Close Friends list, and each user's default audience. */
@Service
public class PostAudienceService {
	private final NamedParameterJdbcTemplate db;

	public PostAudienceService(NamedParameterJdbcTemplate db) {
		this.db = db;
	}

	public record AudienceRequest(String audience, List<UUID> userIds, Boolean setAsDefault) {}
	public record PeopleRequest(List<UUID> userIds) {}

	private static List<UUID> clean(List<UUID> ids, UUID self) {
		LinkedHashSet<UUID> out = new LinkedHashSet<>();
		if (ids != null) {
			for (UUID id : ids) if (id != null && !id.equals(self)) out.add(id);
		}
		if (out.size() > 500) throw ApiException.bad("You can pick up to 500 people.");
		return new ArrayList<>(out);
	}

	private void checkUsersExist(List<UUID> ids) {
		if (ids.isEmpty()) return;
		Integer n = db.queryForObject("SELECT COUNT(*) FROM users WHERE id IN (:ids)", new MapSqlParameterSource("ids", ids), Integer.class);
		if (n == null || n != ids.size()) throw ApiException.bad("One of the people you picked could not be found.");
	}

	private String defaultAudience(UUID userId) {
		List<String> rows = db.queryForList("SELECT default_post_audience FROM user_profiles WHERE user_id = :u", Map.of("u", userId), String.class);
		return rows.isEmpty() || rows.get(0) == null ? PostAudience.PUBLIC : rows.get(0);
	}

	/** Stores the audience for a new post. originalPostId is set for reposts, which may not widen the original's audience. */
	@Transactional
	public void applyOnCreate(UUID postId, UUID authorId, String requested, List<UUID> userIds, UUID originalPostId) {
		String audience = PostAudience.parse(requested);
		List<UUID> people = clean(userIds, authorId);
		if (audience == null) {
			audience = defaultAudience(authorId);
			if ((PostAudience.ONLY_SHOW.equals(audience) || PostAudience.DONT_SHOW.equals(audience)) && people.isEmpty()) {
				String kind = PostAudience.ONLY_SHOW.equals(audience) ? "INCLUDE" : "EXCLUDE";
				people = db.queryForList("SELECT user_id FROM default_post_audience_users WHERE owner_id = :u AND kind = :k",
						new MapSqlParameterSource("u", authorId).addValue("k", kind), UUID.class);
			}
		}
		if (originalPostId != null) {
			audience = narrowForRepost(originalPostId, audience);
		}
		store(postId, authorId, audience, people);
	}

	/**
	 * A repost can be as open as the original or narrower, never wider. PUBLIC originals allow anything.
	 * FOLLOWERS / CLOSE_FRIENDS originals allow the same audience or ONLY_ME (the reposter's followers are not the
	 * original author's). ONLY_SHOW and ONLY_ME originals can only be reposted as ONLY_ME... ONLY_SHOW originals allow
	 * ONLY_SHOW with a subset, which is checked below, or ONLY_ME. DONT_SHOW originals keep their exclusions.
	 */
	private String narrowForRepost(UUID originalId, String requested) {
		List<Map<String, Object>> rows = db.queryForList("SELECT audience, author_user_id FROM social_posts WHERE id = :id", Map.of("id", originalId));
		if (rows.isEmpty()) throw ApiException.notFound("Post not found.");
		String orig = String.valueOf(rows.get(0).get("audience"));
		if (PostAudience.PUBLIC.equals(orig) || orig == null || "null".equals(orig)) return requested;
		if (PostAudience.ONLY_ME.equals(orig)) {
			if (!PostAudience.ONLY_ME.equals(requested)) throw ApiException.bad("This post is private, so it can't be reposted.");
			return requested;
		}
		if (PostAudience.ONLY_ME.equals(requested)) return requested;
		if (PostAudience.FOLLOWERS.equals(orig) || PostAudience.CLOSE_FRIENDS.equals(orig) || PostAudience.DONT_SHOW.equals(orig)) {
			if (PostAudience.PUBLIC.equals(requested)) return orig.equals(PostAudience.DONT_SHOW) ? PostAudience.PUBLIC : orig;
			return requested;
		}
		if (PostAudience.ONLY_SHOW.equals(orig)) {
			if (PostAudience.ONLY_SHOW.equals(requested)) return requested;
			throw ApiException.bad("This post was shared with specific people. You can repost it only as Only me.");
		}
		return requested;
	}

	private void store(UUID postId, UUID authorId, String audience, List<UUID> people) {
		db.update("UPDATE social_posts SET audience = :a WHERE id = :id", new MapSqlParameterSource("id", postId).addValue("a", audience));
		db.update("DELETE FROM social_post_audience_users WHERE post_id = :id", Map.of("id", postId));
		if (PostAudience.ONLY_SHOW.equals(audience) || PostAudience.DONT_SHOW.equals(audience)) {
			if (people.isEmpty() && PostAudience.ONLY_SHOW.equals(audience)) {
				throw ApiException.bad("Pick at least one person to show this post to.");
			}
			checkUsersExist(people);
			String kind = PostAudience.ONLY_SHOW.equals(audience) ? "INCLUDE" : "EXCLUDE";
			for (UUID u : people) {
				db.update("INSERT INTO social_post_audience_users (post_id, user_id, kind) VALUES (:p, :u, :k) ON CONFLICT DO NOTHING",
						new MapSqlParameterSource("p", postId).addValue("u", u).addValue("k", kind));
			}
		}
		// DONT_SHOW reposts of a DONT_SHOW original also hide from the original's excluded people.
	}

	public boolean canView(UUID postId, UUID viewerId) {
		String sql = SocialPostService.POST_SELECT_BASE + " WHERE p.id = :id" + PostAudience.FILTER;
		List<Map<String, Object>> rows = db.query(sql,
				new MapSqlParameterSource("id", postId).addValue("viewerId", viewerId == null ? null : viewerId.toString()),
				(rs, i) -> SocialPostService.mapPostRow(rs));
		return !rows.isEmpty();
	}

	public Map<String, Object> getPost(UUID postId, UUID viewerId) {
		String sql = SocialPostService.POST_SELECT_BASE + " WHERE p.id = :id" + PostAudience.FILTER;
		List<Map<String, Object>> rows = db.query(sql,
				new MapSqlParameterSource("id", postId).addValue("viewerId", viewerId == null ? null : viewerId.toString()),
				(rs, i) -> SocialPostService.mapPostRow(rs));
		if (rows.isEmpty()) throw ApiException.notFound("Post not found.");
		Map<String, Object> post = rows.get(0);
		if (viewerId != null && viewerId.toString().equals(post.get("authorUserId"))) {
			post.put("audienceUserIds", db.queryForList("SELECT user_id FROM social_post_audience_users WHERE post_id = :p", Map.of("p", postId), UUID.class));
		}
		return Map.of("post", post);
	}

	/** Throws 404 when the viewer may not see the post. Used by reactions, comments and reposts. */
	public void requireVisible(UUID postId, UUID viewerId) {
		if (!canView(postId, viewerId)) throw ApiException.notFound("Post not found.");
	}

	@Transactional
	public Map<String, Object> changeAudience(UUID postId, UUID userId, AudienceRequest req) {
		List<UUID> authors = db.queryForList("SELECT author_user_id FROM social_posts WHERE id = :id", Map.of("id", postId), UUID.class);
		if (authors.isEmpty()) throw ApiException.notFound("Post not found.");
		if (!authors.get(0).equals(userId)) throw ApiException.forbidden("Only the author can change who can see this post.");
		String audience = PostAudience.parse(req == null ? null : req.audience());
		if (audience == null) throw ApiException.bad("Choose who can see your post.");
		List<UUID> originals = db.queryForList("SELECT repost_of_post_id FROM social_posts WHERE id = :id AND repost_of_post_id IS NOT NULL", Map.of("id", postId), UUID.class);
		if (!originals.isEmpty()) audience = narrowForRepost(originals.get(0), audience);
		List<UUID> people = clean(req.userIds(), userId);
		store(postId, userId, audience, people);
		if (Boolean.TRUE.equals(req.setAsDefault())) saveDefault(userId, audience, people);
		return getPost(postId, userId);
	}

	private void saveDefault(UUID userId, String audience, List<UUID> people) {
		db.update("UPDATE user_profiles SET default_post_audience = :a WHERE user_id = :u", new MapSqlParameterSource("u", userId).addValue("a", audience));
		db.update("DELETE FROM default_post_audience_users WHERE owner_id = :u", Map.of("u", userId));
		if (PostAudience.ONLY_SHOW.equals(audience) || PostAudience.DONT_SHOW.equals(audience)) {
			String kind = PostAudience.ONLY_SHOW.equals(audience) ? "INCLUDE" : "EXCLUDE";
			for (UUID u : people) {
				db.update("INSERT INTO default_post_audience_users (owner_id, user_id, kind) VALUES (:o, :u, :k) ON CONFLICT DO NOTHING",
						new MapSqlParameterSource("o", userId).addValue("u", u).addValue("k", kind));
			}
		}
	}

	public Map<String, Object> settings(UUID userId) {
		Map<String, Object> out = new LinkedHashMap<>();
		String def = defaultAudience(userId);
		out.put("defaultAudience", def);
		out.put("defaultAudienceUserIds", db.queryForList("SELECT user_id FROM default_post_audience_users WHERE owner_id = :u", Map.of("u", userId), UUID.class));
		out.put("closeFriends", closeFriends(userId));
		return out;
	}

	@Transactional
	public Map<String, Object> setDefault(UUID userId, AudienceRequest req) {
		String audience = PostAudience.parse(req == null ? null : req.audience());
		if (audience == null) throw ApiException.bad("Choose who can see your post.");
		saveDefault(userId, audience, clean(req.userIds(), userId));
		return settings(userId);
	}

	public List<Map<String, Object>> closeFriends(UUID userId) {
		return db.query("""
				SELECT u.id, up.handle, up.display_name, up.avatar_url
				FROM close_friends cf
				JOIN users u ON u.id = cf.friend_id
				LEFT JOIN user_profiles up ON up.user_id = u.id
				WHERE cf.owner_id = :u
				ORDER BY up.display_name NULLS LAST
				""", Map.of("u", userId), (rs, i) -> {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("id", rs.getObject("id", UUID.class));
			m.put("handle", rs.getString("handle"));
			m.put("name", rs.getString("display_name"));
			m.put("avatarUrl", rs.getString("avatar_url"));
			return m;
		});
	}

	@Transactional
	public Map<String, Object> setCloseFriends(UUID userId, List<UUID> ids) {
		List<UUID> people = clean(ids, userId);
		checkUsersExist(people);
		db.update("DELETE FROM close_friends WHERE owner_id = :u", Map.of("u", userId));
		for (UUID f : people) {
			db.update("INSERT INTO close_friends (owner_id, friend_id) VALUES (:u, :f) ON CONFLICT DO NOTHING",
					new MapSqlParameterSource("u", userId).addValue("f", f));
		}
		return Map.of("closeFriends", closeFriends(userId));
	}
}

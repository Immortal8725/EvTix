package za.vula.api.shop;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import za.vula.api.common.ApiException;

/** Post audience (V88) against a real Postgres migrated by Flyway. Needs VULA_TEST_DB_URL. */
@SpringBootTest(properties = {
		"spring.datasource.url=${VULA_TEST_DB_URL}",
		"spring.datasource.username=${VULA_TEST_DB_USER:vula}",
		"spring.datasource.password=${VULA_TEST_DB_PASSWORD:}" })
@ActiveProfiles("dev")
@EnabledIfEnvironmentVariable(named = "VULA_TEST_DB_URL", matches = ".+")
class PostAudiencePostgresIntegrationTest {
	@Autowired NamedParameterJdbcTemplate db;
	@Autowired SocialPostService posts;
	@Autowired PostAudienceService audience;
	@Autowired PostEngagementService engagement;
	@Autowired FeedRankingService feed;

	UUID newUser(String name) {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(Math.abs(id.getLeastSignificantBits())) + "00000000";
		db.update("INSERT INTO users (id, phone, first_name, role) VALUES (:id, :p, :n, 'buyer')",
				new MapSqlParameterSource("id", id).addValue("p", "08" + digits.substring(0, 8)).addValue("n", name));
		db.update("INSERT INTO user_profiles (user_id, handle, display_name) VALUES (:id, :h, :n) ON CONFLICT (user_id) DO NOTHING",
				new MapSqlParameterSource("id", id).addValue("h", "au" + id.toString().substring(0, 8)).addValue("n", name));
		return id;
	}

	void follow(UUID follower, UUID following) {
		db.update("INSERT INTO user_follows (follower_id, following_id, status) VALUES (:a, :b, 'ACCEPTED') ON CONFLICT DO NOTHING",
				new MapSqlParameterSource("a", follower).addValue("b", following));
	}

	UUID post(UUID author, String caption, String aud, List<UUID> people) {
		Map<String, Object> p = posts.createPost(author, "buyer", new SocialPostService.CreatePostRequest(
				null, caption, null, "Pretoria", null, null, null, null, null, null, null, aud, people));
		return UUID.fromString(String.valueOf(p.get("id")));
	}

	boolean inList(UUID viewer, UUID postId) {
		return posts.listPosts(viewer, null, null, null).stream().anyMatch(p -> postId.toString().equals(p.get("id")));
	}

	boolean detailVisible(UUID viewer, UUID postId) {
		try {
			audience.getPost(postId, viewer);
			return true;
		} catch (ApiException e) {
			assertEquals(404, e.getStatus().value());
			return false;
		}
	}

	@SuppressWarnings("unchecked")
	boolean onWall(UUID viewer, UUID author, UUID postId) {
		String handle = db.queryForObject("SELECT handle FROM user_profiles WHERE user_id = :u", Map.of("u", author), String.class);
		Map<String, Object> res = posts.getUserWall(handle, viewer);
		for (Object v : res.values()) {
			if (v instanceof List<?> l && (l.isEmpty() || l.get(0) instanceof Map<?, ?>)) {
				boolean match = ((List<Map<String, Object>>) v).stream().anyMatch(p -> postId.toString().equals(String.valueOf(p.get("id"))));
				if (match) return true;
			}
		}
		return false;
	}


	@SuppressWarnings("unchecked")
	boolean inFeed(UUID viewer, String mode, UUID postId) {
		List<Map<String, Object>> items = (List<Map<String, Object>>) feed.feed(viewer, mode, null, null, 200, true).get("posts");
		return items.stream().anyMatch(p -> postId.toString().equals(String.valueOf(p.get("id"))));
	}

	@Test
	void publicPostIsVisibleToEveryoneIncludingSignedOut() {
		UUID a = newUser("Author");
		UUID b = newUser("Stranger");
		UUID id = post(a, "public " + a, "PUBLIC", null);
		assertTrue(inList(null, id));
		assertTrue(inList(b, id));
		assertTrue(detailVisible(null, id));
		assertTrue(onWall(b, a, id));
	}

	@Test
	void followersOnlyPostIsHiddenFromNonFollowers() {
		UUID a = newUser("Author");
		UUID follower = newUser("Follower");
		UUID stranger = newUser("Stranger");
		follow(follower, a);
		UUID id = post(a, "followers", "FOLLOWERS", null);
		assertTrue(detailVisible(a, id));
		assertTrue(detailVisible(follower, id));
		assertTrue(inList(follower, id));
		assertTrue(onWall(follower, a, id));
		assertFalse(detailVisible(stranger, id));
		assertFalse(detailVisible(null, id));
		assertFalse(inList(stranger, id));
		assertFalse(inList(null, id));
		assertFalse(onWall(stranger, a, id));
		assertTrue(inFeed(follower, "for_you", id));
		assertTrue(inFeed(follower, "following", id));
		assertFalse(inFeed(stranger, "for_you", id));
		assertFalse(inFeed(null, "for_you", id));
	}

	@Test
	void commentsOnAHiddenPostAreNotFoundForOthers() {
		UUID a = newUser("Author");
		UUID stranger = newUser("Stranger");
		UUID id = post(a, "me", "ONLY_ME", null);
		ApiException hidden = assertThrows(ApiException.class, () -> engagement.listComments(id, null));
		assertEquals(404, hidden.getStatus().value());
		assertDoesNotThrow(() -> engagement.listComments(id, new za.vula.api.security.AuthUser(a, "buyer", null, null, null, null)));
	}

	@Test
	void closeFriendsPostIsVisibleOnlyToTheCloseFriendsList() {
		UUID a = newUser("Author");
		UUID close = newUser("Close");
		UUID follower = newUser("Follower");
		follow(follower, a);
		db.update("INSERT INTO close_friends (owner_id, friend_id) VALUES (:a, :b)", new MapSqlParameterSource("a", a).addValue("b", close));
		UUID id = post(a, "close", "CLOSE_FRIENDS", null);
		assertTrue(detailVisible(close, id));
		assertTrue(detailVisible(a, id));
		assertFalse(detailVisible(follower, id));
		assertFalse(inList(follower, id));
	}

	@Test
	void onlyShowToAndDontShowTo() {
		UUID a = newUser("Author");
		UUID picked = newUser("Picked");
		UUID other = newUser("Other");
		UUID only = post(a, "only", "ONLY_SHOW", List.of(picked));
		assertTrue(detailVisible(picked, only));
		assertFalse(detailVisible(other, only));
		assertFalse(inList(other, only));
		assertTrue(inList(picked, only));

		UUID hide = post(a, "hide", "DONT_SHOW", List.of(other));
		assertFalse(detailVisible(other, hide));
		assertTrue(detailVisible(picked, hide));
		assertTrue(detailVisible(null, hide));
		assertFalse(onWall(other, a, hide));
	}

	@Test
	void onlyMeIsVisibleOnlyToTheAuthor() {
		UUID a = newUser("Author");
		UUID b = newUser("Other");
		follow(b, a);
		UUID id = post(a, "me", "ONLY_ME", null);
		assertTrue(detailVisible(a, id));
		assertTrue(inList(a, id));
		assertFalse(detailVisible(b, id));
		assertFalse(detailVisible(null, id));
		assertFalse(onWall(b, a, id));
	}

	@Test
	void repostCannotWidenTheOriginalAudience() {
		UUID a = newUser("Author");
		UUID reposter = newUser("Reposter");
		UUID stranger = newUser("Stranger");
		follow(reposter, a);
		UUID original = post(a, "followers original", "FOLLOWERS", null);
		Map<String, Object> rp = posts.repost(reposter, "buyer", new SocialPostService.RepostRequest(
				original, null, null, "sharing", null, null, "PUBLIC", null));
		UUID repostId = UUID.fromString(String.valueOf(rp.get("id")));
		assertEquals("FOLLOWERS", rp.get("audience"));
		assertFalse(detailVisible(stranger, repostId));

		UUID priv = post(a, "private", "ONLY_ME", null);
		assertThrows(ApiException.class, () -> posts.repost(a, "buyer", new SocialPostService.RepostRequest(
				priv, null, null, "x", null, null, "PUBLIC", null)));
		assertThrows(ApiException.class, () -> posts.repost(stranger, "buyer", new SocialPostService.RepostRequest(
				original, null, null, "x", null, null, null, null)));
	}

	@Test
	void authorCanChangeAudienceLaterAndDefaultIsSaved() {
		UUID a = newUser("Author");
		UUID b = newUser("Other");
		UUID id = post(a, "later", "PUBLIC", null);
		assertTrue(detailVisible(b, id));
		audience.changeAudience(id, a, new PostAudienceService.AudienceRequest("ONLY_ME", null, true));
		assertFalse(detailVisible(b, id));
		assertThrows(ApiException.class, () -> audience.changeAudience(id, b, new PostAudienceService.AudienceRequest("PUBLIC", null, false)));
		assertEquals("ONLY_ME", audience.settings(a).get("defaultAudience"));
		UUID next = post(a, "default applied", null, null);
		@SuppressWarnings("unchecked")
		Map<String, Object> got = (Map<String, Object>) audience.getPost(next, a).get("post");
		assertEquals("ONLY_ME", got.get("audience"));
	}
}

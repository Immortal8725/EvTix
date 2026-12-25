package za.vula.api.engagement;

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
import za.vula.api.security.AuthUser;
import za.vula.api.shop.SocialPostService;

/**
 * Runs the event engagement SQL and video post inserts against a real Postgres migrated by Flyway.
 * Needs VULA_TEST_DB_URL=jdbc:postgresql://127.0.0.1:55477/vula (user vula). Skipped without it.
 */
@SpringBootTest(properties = {
		"spring.datasource.url=${VULA_TEST_DB_URL}",
		"spring.datasource.username=${VULA_TEST_DB_USER:vula}",
		"spring.datasource.password=${VULA_TEST_DB_PASSWORD:}" })
@ActiveProfiles("dev")
@EnabledIfEnvironmentVariable(named = "VULA_TEST_DB_URL", matches = ".+")
class EventEngagementPostgresIntegrationTest {
	@Autowired NamedParameterJdbcTemplate db;
	@Autowired EventEngagementService engagement;
	@Autowired SocialPostService posts;

	UUID newUser() {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(Math.abs(id.getLeastSignificantBits())) + "00000000";
		db.update("INSERT INTO users (id, phone, role) VALUES (:id, :p, 'buyer')",
				new MapSqlParameterSource("id", id).addValue("p", "07" + digits.substring(0, 8)));
		return id;
	}

	UUID anyEvent() {
		return db.queryForObject("SELECT id FROM events ORDER BY created_at LIMIT 1", Map.of(), UUID.class);
	}

	static AuthUser member(UUID id) {
		return new AuthUser(id, "buyer", null, null, null, null);
	}

	@Test
	@SuppressWarnings("unchecked")
	void likeSaveGoingToggleAndBatchCountsOnRealPostgres() {
		UUID event = anyEvent();
		assertNotNull(event, "seed data should include an event");
		UUID u1 = newUser();
		UUID u2 = newUser();

		Map<String, Object> liked = engagement.toggle(u1, event, "LIKE");
		assertEquals(true, liked.get("active"));
		assertEquals(true, liked.get("liked"));
		engagement.toggle(u2, event, "LIKE");
		engagement.toggle(u2, event, "GOING");
		engagement.toggle(u1, event, "SAVE");

		Map<String, Object> batch = engagement.batch(List.of(event, UUID.randomUUID()), member(u1));
		Map<String, Map<String, Object>> byId = (Map<String, Map<String, Object>>) batch.get("engagements");
		Map<String, Object> mine = byId.get(event.toString());
		assertTrue(((Number) mine.get("likeCount")).intValue() >= 2);
		assertTrue(((Number) mine.get("goingCount")).intValue() >= 1);
		assertTrue(((Number) mine.get("saveCount")).intValue() >= 1);
		assertEquals(true, mine.get("liked"));
		assertEquals(true, mine.get("saved"));
		assertEquals(false, mine.get("going"));

		Map<String, Object> anon = engagement.batch(List.of(event), null);
		Map<String, Object> anonRow = ((List<Map<String, Object>>) anon.get("events")).get(0);
		assertEquals(false, anonRow.get("liked"));
		assertEquals(mine.get("likeCount"), anonRow.get("likeCount"));
		assertEquals(false, anon.get("signedIn"));

		Map<String, Object> unliked = engagement.toggle(u1, event, "like");
		assertEquals(false, unliked.get("active"));
		assertEquals(false, unliked.get("liked"));
		assertEquals(((Number) mine.get("likeCount")).intValue() - 1, ((Number) unliked.get("likeCount")).intValue());

		assertThrows(ApiException.class, () -> engagement.toggle(u1, UUID.randomUUID(), "LIKE"));
		assertThrows(ApiException.class, () -> engagement.toggle(u1, event, "WAVE"));
	}

	@Test
	@SuppressWarnings("unchecked")
	void commentsAreStoredListedAndSoftDeleted() {
		UUID event = anyEvent();
		UUID author = newUser();
		UUID other = newUser();
		int before = ((Number) engagement.listComments(event, null).get("commentCount")).intValue();

		Map<String, Object> created = engagement.addComment(member(author), event, "  See you there!  ");
		Map<String, Object> comment = (Map<String, Object>) created.get("comment");
		assertEquals("See you there!", comment.get("body"));
		assertEquals(true, comment.get("isOwner"));
		assertEquals(before + 1, ((Number) created.get("commentCount")).intValue());
		UUID commentId = UUID.fromString((String) comment.get("id"));

		List<Map<String, Object>> seenByOther = (List<Map<String, Object>>) engagement.listComments(event, member(other)).get("comments");
		Map<String, Object> row = seenByOther.stream().filter(c -> commentId.toString().equals(c.get("id"))).findFirst().orElseThrow();
		assertEquals(false, row.get("isOwner"));
		assertEquals(false, row.get("canDelete"));

		assertThrows(ApiException.class, () -> engagement.deleteComment(member(other), event, commentId));
		assertThrows(ApiException.class, () -> engagement.addComment(member(author), event, "x".repeat(501)));

		Map<String, Object> deleted = engagement.deleteComment(member(author), event, commentId);
		assertEquals(true, deleted.get("deleted"));
		assertEquals(before, ((Number) deleted.get("commentCount")).intValue());
		assertNotNull(db.queryForObject("SELECT deleted_at FROM event_comments WHERE id = :id", Map.of("id", commentId), Object.class));
		assertThrows(ApiException.class, () -> engagement.deleteComment(member(author), event, commentId));

		Map<String, Object> batch = engagement.batch(List.of(event), null);
		Map<String, Object> counts = ((List<Map<String, Object>>) batch.get("events")).get(0);
		assertEquals(before, ((Number) counts.get("commentCount")).intValue());
	}

	@Test
	void videoOnlyPostIsPublishedAndReturned() {
		UUID author = newUser();
		String url = "/api/v1/media/posts/video/" + author + "/" + UUID.randomUUID() + ".mp4";
		Map<String, Object> post = posts.createPost(author, "buyer", new SocialPostService.CreatePostRequest(
				null, "", null, "Pretoria", null, null, null, null, null, url, 42));
		assertEquals(url, post.get("videoUrl"));
		assertEquals(42, ((Number) post.get("videoDurationSec")).intValue());

		Map<String, Object> text = posts.createPost(author, "buyer", new SocialPostService.CreatePostRequest(
				null, "Hello Pretoria", null, "Pretoria", null, null, null, null, null));
		assertNull(text.get("videoUrl"));
		assertNull(text.get("videoDurationSec"));

		assertThrows(ApiException.class, () -> posts.createPost(author, "buyer", new SocialPostService.CreatePostRequest(
				null, "", null, "Pretoria", null, null, null, null, null, url, 61)));
		assertThrows(ApiException.class, () -> posts.createPost(author, "buyer", new SocialPostService.CreatePostRequest(
				null, "Both", "https://example.com/a.jpg", "Pretoria", null, null, null, null, null, url, 10)));
		assertThrows(ApiException.class, () -> posts.createPost(author, "buyer", new SocialPostService.CreatePostRequest(
				null, "", null, "Pretoria", null, null, null, null, null)));
	}
}

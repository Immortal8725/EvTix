package za.vula.api.social;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import za.vula.api.common.ApiException;
import za.vula.api.organizer.tier.OrganizerTierService;
import za.vula.api.security.AuthUser;

/**
 * Stories against a real Postgres migrated by Flyway (V1-V76).
 * Needs VULA_TEST_DB_URL=jdbc:postgresql://127.0.0.1:55437/vula (user vula). Skipped without it.
 */
@SpringBootTest(properties = {
		"spring.datasource.url=${VULA_TEST_DB_URL}",
		"spring.datasource.username=${VULA_TEST_DB_USER:vula}",
		"spring.datasource.password=${VULA_TEST_DB_PASSWORD:}" })
@ActiveProfiles("dev")
@EnabledIfEnvironmentVariable(named = "VULA_TEST_DB_URL", matches = ".+")
class StoryServiceTest {

	@Autowired NamedParameterJdbcTemplate db;
	@Autowired StoryService stories;
	@Autowired OrganizerTierService tiers;

	final ObjectMapper mapper = new ObjectMapper();

	UUID freeUser;
	UUID tier1;
	UUID tier2;
	UUID tier3;
	UUID viewer;

	static AuthUser user(UUID id) {
		return new AuthUser(id, "buyer", "", null, null, null);
	}

	UUID newUser(String role) {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(Math.abs(id.getLeastSignificantBits()) % 100000000L);
		String phone = "08" + "0".repeat(8 - digits.length()) + digits;
		db.update("INSERT INTO users (id, phone, first_name, role) VALUES (:id, :p, 'Story', :r)",
				new MapSqlParameterSource("id", id).addValue("p", phone).addValue("r", role));
		return id;
	}

	void subscribe(UUID id, String tier, String status) {
		db.update("""
				INSERT INTO organizer_subscriptions (user_id, tier, status) VALUES (:u, :t, :s)
				ON CONFLICT (user_id) DO UPDATE SET tier = EXCLUDED.tier, status = EXCLUDED.status
				""", new MapSqlParameterSource("u", id).addValue("t", tier).addValue("s", status));
	}

	StoryService.CreateStoryRequest req(String json) throws Exception {
		return mapper.readValue(json, StoryService.CreateStoryRequest.class);
	}

	@BeforeEach
	void setUp() {
		db.update("DELETE FROM user_stories", Map.of());
		freeUser = newUser("buyer");
		tier1 = newUser("organizer");
		tier2 = newUser("organizer");
		tier3 = newUser("organizer");
		viewer = newUser("buyer");
		subscribe(tier1, "TIER_1", "ACTIVE");
		subscribe(tier2, "TIER_2", "ACTIVE");
		subscribe(tier3, "TIER_3", "ACTIVE");
	}

	@SuppressWarnings("unchecked")
	static List<Map<String, Object>> list(Map<String, Object> res) {
		return (List<Map<String, Object>>) res.get("stories");
	}

	@Test
	void anySignedInUserCanPostA24HourStory() throws Exception {
		Map<String, Object> s = stories.create(user(freeUser), req("{\"caption\":\"Braai tonight\",\"backgroundStyle\":\"gold\"}"));
		assertEquals(false, s.get("isRecurring"));
		assertEquals("NONE", s.get("recurrenceRule"));
		assertEquals(true, s.get("isOwner"));
		assertEquals("gold", s.get("backgroundStyle"));
		Long hours = db.queryForObject(
				"SELECT ROUND(EXTRACT(EPOCH FROM (expires_at - created_at)) / 3600) FROM user_stories WHERE id = :id",
				Map.of("id", UUID.fromString((String) s.get("id"))), Long.class);
		assertEquals(24L, hours);
		assertTrue(list(stories.feed(null)).stream().anyMatch(x -> x.get("id").equals(s.get("id"))));
	}

	@Test
	void tier3OrganiserCanCreateRecurringStory() throws Exception {
		Map<String, Object> s = stories.create(user(tier3),
				req("{\"caption\":\"Sunday worship 9am\",\"recurrenceRule\":\"WEEKLY\",\"recurrenceDays\":[\"SUN\"]}"));
		assertEquals(true, s.get("isRecurring"));
		assertEquals("WEEKLY", s.get("recurrenceRule"));
		assertEquals("SUN", s.get("recurrenceDays"));
		assertEquals(true, s.get("recurrenceActive"));
		assertEquals("TIER_3", s.get("tier"));
	}

	@Test
	void freeTier1AndTier2AreRejectedWith403() throws Exception {
		for (UUID u : List.of(freeUser, tier1, tier2)) {
			ApiException ex = assertThrows(ApiException.class, () -> stories.create(user(u),
					req("{\"caption\":\"Weekly\",\"recurrenceRule\":\"DAILY\"}")));
			assertEquals(403, ex.getStatus().value());
			assertTrue(ex.getMessage().contains("Premier Promoter"));
		}
		assertEquals(0L, db.queryForObject("SELECT COUNT(*) FROM user_stories", Map.of(), Long.class));
	}

	@Test
	void lapsedTier3CannotCreateRecurringStory() throws Exception {
		subscribe(tier3, "TIER_3", "CANCELED");
		ApiException ex = assertThrows(ApiException.class, () -> stories.create(user(tier3),
				req("{\"caption\":\"Weekly\",\"recurrenceRule\":\"WEEKLY\",\"recurrenceDays\":\"FRI,SAT\"}")));
		assertEquals(403, ex.getStatus().value());
	}

	@Test
	void weeklyRecurringStoryOnlyShowsOnItsSastDays() throws Exception {
		Map<String, Object> s = stories.create(user(tier3),
				req("{\"caption\":\"Weekend specials\",\"recurrenceRule\":\"WEEKLY\",\"recurrenceDays\":\"FRI,SAT,SUN\"}"));
		String today = StoryRules.dayCode(ZonedDateTime.now(StoryRules.SAST).getDayOfWeek());
		boolean scheduledToday = List.of("FRI", "SAT", "SUN").contains(today);
		boolean inFeed = list(stories.feed(null)).stream().anyMatch(x -> x.get("id").equals(s.get("id")));
		assertEquals(scheduledToday, inFeed);

		UUID id = UUID.fromString((String) s.get("id"));
		db.update("UPDATE user_stories SET recurrence_days = :d WHERE id = :id", Map.of("d", today, "id", id));
		assertTrue(list(stories.feed(null)).stream().anyMatch(x -> x.get("id").equals(s.get("id"))));
		String other = today.equals("MON") ? "TUE" : "MON";
		db.update("UPDATE user_stories SET recurrence_days = :d WHERE id = :id", Map.of("d", other, "id", id));
		assertFalse(list(stories.feed(null)).stream().anyMatch(x -> x.get("id").equals(s.get("id"))));
		assertTrue(list(stories.mine(user(tier3))).stream().anyMatch(x -> x.get("id").equals(s.get("id"))));
	}

	@Test
	void recurringStoryHidesWhenOwnerDropsBelowTier3() throws Exception {
		Map<String, Object> s = stories.create(user(tier3), req("{\"caption\":\"Daily\",\"recurrenceRule\":\"DAILY\"}"));
		assertTrue(list(stories.feed(null)).stream().anyMatch(x -> x.get("id").equals(s.get("id"))));
		subscribe(tier3, "TIER_2", "ACTIVE");
		assertFalse(list(stories.feed(null)).stream().anyMatch(x -> x.get("id").equals(s.get("id"))));
	}

	@Test
	void expired24hStoryLeavesTheFeed() throws Exception {
		Map<String, Object> s = stories.create(user(freeUser), req("{\"caption\":\"Old\"}"));
		db.update("UPDATE user_stories SET expires_at = NOW() - INTERVAL '1 minute' WHERE id = :id",
				Map.of("id", UUID.fromString((String) s.get("id"))));
		assertFalse(list(stories.feed(null)).stream().anyMatch(x -> x.get("id").equals(s.get("id"))));
	}

	@Test
	void pauseResumeReactionsRepliesViewsAndDelete() throws Exception {
		Map<String, Object> s = stories.create(user(tier3), req("{\"caption\":\"Daily hype\",\"recurrenceRule\":\"DAILY\"}"));
		UUID id = UUID.fromString((String) s.get("id"));

		assertEquals(403, assertThrows(ApiException.class, () -> stories.updateRecurrence(user(viewer), id,
				new StoryService.RecurrenceRequest(false, null, null))).getStatus().value());
		assertEquals(403, assertThrows(ApiException.class, () -> stories.delete(user(viewer), id)).getStatus().value());

		Map<String, Object> paused = stories.updateRecurrence(user(tier3), id, new StoryService.RecurrenceRequest(false, null, null));
		assertEquals(false, paused.get("recurrenceActive"));
		assertFalse(list(stories.feed(null)).stream().anyMatch(x -> x.get("id").equals(s.get("id"))));
		assertTrue(list(stories.mine(user(tier3))).stream().anyMatch(x -> x.get("id").equals(s.get("id"))));

		Map<String, Object> resumed = stories.updateRecurrence(user(tier3), id, new StoryService.RecurrenceRequest(true, null, null));
		assertEquals(true, resumed.get("recurrenceActive"));
		assertTrue(list(stories.feed(null)).stream().anyMatch(x -> x.get("id").equals(s.get("id"))));

		assertEquals("FIRE", stories.react(user(viewer), id, "fire").get("myReaction"));
		assertEquals("HEART", stories.react(user(viewer), id, "HEART").get("myReaction"));
		Map<String, Object> off = stories.react(user(viewer), id, "HEART");
		assertNull(off.get("myReaction"));
		assertEquals(0, off.get("reactionCount"));
		stories.react(user(viewer), id, "CLAP");

		stories.reply(user(viewer), id, "See you there!");
		assertEquals(1, ((List<?>) stories.replies(user(tier3), id).get("replies")).size());

		stories.view(user(viewer), id);
		Map<String, Object> v = stories.view(user(viewer), id);
		assertEquals(1L, ((Number) v.get("viewCount")).longValue());

		Map<String, Object> seen = list(stories.feed(user(viewer))).stream()
				.filter(x -> x.get("id").equals(s.get("id"))).findFirst().orElseThrow();
		assertEquals("CLAP", seen.get("myReaction"));
		assertEquals(1L, ((Number) seen.get("replyCount")).longValue());
		assertEquals(1L, ((Number) seen.get("viewCount")).longValue());
		assertEquals(false, seen.get("isOwner"));

		stories.delete(user(tier3), id);
		assertFalse(list(stories.feed(null)).stream().anyMatch(x -> x.get("id").equals(s.get("id"))));
		assertThrows(ApiException.class, () -> stories.react(user(viewer), id, "FIRE"));
	}

	@Test
	void resumeAfterTierLapseIsRejected() throws Exception {
		Map<String, Object> s = stories.create(user(tier3), req("{\"caption\":\"Daily\",\"recurrenceRule\":\"DAILY\"}"));
		UUID id = UUID.fromString((String) s.get("id"));
		stories.updateRecurrence(user(tier3), id, new StoryService.RecurrenceRequest(false, null, null));
		subscribe(tier3, "TIER_3", "PAST_DUE");
		assertEquals(403, assertThrows(ApiException.class, () -> stories.updateRecurrence(user(tier3), id,
				new StoryService.RecurrenceRequest(true, null, null))).getStatus().value());
		assertEquals(false, stories.updateRecurrence(user(tier3), id, new StoryService.RecurrenceRequest(false, null, null)).get("recurrenceActive"));
	}

	@Test
	void tierEntitlementExposesRecurringStoriesOnlyForTier3() {
		@SuppressWarnings("unchecked")
		Map<String, Object> e3 = (Map<String, Object>) tiers.getMyTier(tier3).get("entitlements");
		@SuppressWarnings("unchecked")
		Map<String, Object> e2 = (Map<String, Object>) tiers.getMyTier(tier2).get("entitlements");
		assertEquals(true, e3.get("recurringStories"));
		assertEquals(false, e2.get("recurringStories"));
	}
}

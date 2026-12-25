package za.vula.api.social;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import za.vula.api.common.ApiException;
import za.vula.api.repo.UserRepo;
import za.vula.api.service.NotifyService;

class SocialSuiteTest {

	@Test
	void thoughtNoteValidationAnd24HourExpiry() {
		assertEquals("Heading to Pretoria groove tonight",
				SocialRules.validateThoughtNote("  Heading to Pretoria\ngroove   tonight  "));
		assertNull(SocialRules.validateThoughtNote("   "));
		assertNull(SocialRules.validateThoughtNote(null));
		assertThrows(ApiException.class, () -> SocialRules.validateThoughtNote("a".repeat(61)));

		OffsetDateTime now = OffsetDateTime.now();
		assertEquals("Live at Loftus", SocialRules.activeThoughtNote("Live at Loftus", now.minusHours(23), now));
		assertNull(SocialRules.activeThoughtNote("Expired note", now.minusHours(25), now));
		assertNull(SocialRules.activeThoughtNote("   ", now.minusMinutes(5), now));
		assertNull(SocialRules.activeThoughtNote("No timestamp", null, now));
	}

	@Test
	void coverUrlAndAtAGlanceValidation() {
		assertEquals("https://cdn.azantix.co.za/cover.jpg",
				SocialRules.validateCoverUrl(" https://cdn.azantix.co.za/cover.jpg "));
		assertEquals("/api/v1/media/posts/2026/cover-123.jpg",
				SocialRules.validateCoverUrl("/api/v1/media/posts/2026/cover-123.jpg"));
		assertNull(SocialRules.validateCoverUrl(""));
		assertThrows(ApiException.class, () -> SocialRules.validateCoverUrl("http://insecure.example.com/a.jpg"));
		assertThrows(ApiException.class, () -> SocialRules.validateCoverUrl("javascript:alert(1)"));

		assertEquals("Louis Trichardt", SocialRules.validateHometown("  Louis   Trichardt "));
		assertNull(SocialRules.validateHometown("  "));
		assertThrows(ApiException.class, () -> SocialRules.validateHometown("x".repeat(101)));

		assertEquals("Software Developer at CyberForgeTech",
				SocialRules.validateWorkTitle(" Software Developer   at CyberForgeTech "));
		assertThrows(ApiException.class, () -> SocialRules.validateWorkTitle("x".repeat(121)));
	}

	@Test
	void dashboardRangeAndPercentDeltaRules() {
		assertEquals("28d", SocialRules.normalizeDashboardRange(null));
		assertEquals("28d", SocialRules.normalizeDashboardRange("28d"));
		assertEquals("7d", SocialRules.normalizeDashboardRange("7D"));
		assertEquals("today", SocialRules.normalizeDashboardRange("today"));
		assertEquals("28d", SocialRules.normalizeDashboardRange("unknown"));

		assertEquals(0, SocialRules.percentDelta(0, 0));
		assertEquals(100, SocialRules.percentDelta(12, 0));
		assertEquals(50, SocialRules.percentDelta(15, 10));
		assertEquals(-50, SocialRules.percentDelta(5, 10));
	}

	@Test
	void updateThoughtNoteSavesAndClearsInDb() {
		NamedParameterJdbcTemplate db = mock(NamedParameterJdbcTemplate.class);
		UserRepo users = mock(UserRepo.class);
		NotifyService notify = mock(NotifyService.class);
		UUID me = UUID.randomUUID();

		when(db.queryForList(contains("SELECT handle FROM user_profiles"), anyMap(), eq(String.class)))
				.thenReturn(List.of("sandile_za"));

		SocialService svc = new SocialService(db, users, notify);

		Map<String, Object> saved = svc.updateThoughtNote(me, "Weekend vibes in Pretoria");
		assertEquals("Weekend vibes in Pretoria", saved.get("thoughtNote"));
		assertNotNull(saved.get("thoughtUpdatedAt"));
		verify(db).update(contains("SET thought_note = :note"), any(MapSqlParameterSource.class));

		Map<String, Object> cleared = svc.updateThoughtNote(me, "   ");
		assertNull(cleared.get("thoughtNote"));
		assertNull(cleared.get("thoughtUpdatedAt"));
		verify(db).update(contains("SET thought_note = NULL"), anyMap());
	}

	@Test
	@SuppressWarnings("unchecked")
	void socialNotificationsReturnsMentionsReactionsAndComments() {
		NamedParameterJdbcTemplate db = mock(NamedParameterJdbcTemplate.class);
		UserRepo users = mock(UserRepo.class);
		NotifyService notify = mock(NotifyService.class);
		UUID me = UUID.randomUUID();

		when(db.queryForList(contains("SELECT handle FROM user_profiles"), anyMap(), eq(String.class)))
				.thenReturn(List.of("sandile_za"));
		when(db.query(contains("FROM user_mentions"), anyMap(), any(RowMapper.class)))
				.thenReturn(List.of());
		when(db.query(contains("FROM social_post_reactions"), anyMap(), any(RowMapper.class)))
				.thenReturn(List.of(Map.of("postId", UUID.randomUUID(), "emoji", "FIRE", "actorHandle", "thabo")));
		when(db.query(contains("FROM social_post_comments"), anyMap(), any(RowMapper.class)))
				.thenReturn(List.of(Map.of("id", UUID.randomUUID(), "postId", UUID.randomUUID(), "commentSnippet", "See you there!")));

		SocialService svc = new SocialService(db, users, notify);
		Map<String, Object> res = svc.socialNotifications(me);

		assertTrue(res.containsKey("mentions"));
		assertEquals(1, ((List<?>) res.get("reactions")).size());
		assertEquals(1, ((List<?>) res.get("comments")).size());
	}

	@Test
	@SuppressWarnings("unchecked")
	void creatorDashboardReturnsRealMetricsAndHonestZeros() {
		NamedParameterJdbcTemplate db = mock(NamedParameterJdbcTemplate.class);
		SocialService social = mock(SocialService.class);
		UUID me = UUID.randomUUID();

		when(social.ensureProfile(me)).thenReturn("sandile_za");
		when(db.queryForMap(contains("FROM user_profiles"), anyMap())).thenReturn(Map.of(
				"handle", "sandile_za",
				"display_name", "Sandile",
				"avatar_url", "",
				"follower_count", 42L,
				"posts_count", 5L));
		when(db.query(contains("FROM social_post_comments"), anyMap(), any(RowMapper.class)))
				.thenReturn(List.of(Map.of("id", UUID.randomUUID(), "actorName", "Kabelo", "commentSnippet", "Nice!")));
		when(db.queryForObject(anyString(), any(MapSqlParameterSource.class), eq(Long.class)))
				.thenReturn(0L);

		CreatorDashboardService svc = new CreatorDashboardService(db, social);
		Map<String, Object> res = svc.dashboard(me, "7d");

		Map<String, Object> analytics = (Map<String, Object>) res.get("analytics");
		assertEquals("7d", analytics.get("range"));
		assertEquals(0L, analytics.get("views"));
		assertEquals(0L, analytics.get("earningsCents"));
		assertEquals(0L, analytics.get("engagement"));
		assertEquals(0L, analytics.get("follows"));
		assertEquals(1, ((List<?>) res.get("unansweredComments")).size());
	}
}

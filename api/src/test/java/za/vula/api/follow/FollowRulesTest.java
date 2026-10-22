package za.vula.api.follow;

import static org.junit.jupiter.api.Assertions.*;

import java.time.OffsetDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;

class FollowRulesTest {
	static final OffsetDateTime NOW = OffsetDateTime.parse("2026-10-22T12:00:00+02:00");

	@Test
	void kindsAreNormalised() {
		assertEquals("organiser", FollowRules.kind("organizer"));
		assertEquals("artist", FollowRules.kind("Artist"));
		assertThrows(ApiException.class, () -> FollowRules.kind("fan"));
	}

	@Test
	void slugIsUrlSafe() {
		assertEquals("dj-maphorisa-friends", FollowRules.slug("DJ Maphorisa & Friends!"));
	}

	@Test
	void dedupeOncePerEventAndWallOncePerDay() {
		UUID u = UUID.randomUUID(), p = UUID.randomUUID(), e = UUID.randomUUID();
		assertEquals(FollowRules.dedupeKey("announce", u, "artist", p, e, NOW), FollowRules.dedupeKey("announce", u, "venue", UUID.randomUUID(), e, NOW.plusDays(3)));
		assertNotEquals(FollowRules.dedupeKey("announce", u, "artist", p, e, NOW), FollowRules.dedupeKey("onsale", u, "artist", p, e, NOW));
		String morning = FollowRules.dedupeKey("wall", u, "artist", p, null, NOW.withHour(7));
		assertEquals(morning, FollowRules.dedupeKey("wall", u, "artist", p, UUID.randomUUID(), NOW.withHour(23)));
		assertNotEquals(morning, FollowRules.dedupeKey("wall", u, "artist", p, null, NOW.plusDays(1)));
		assertThrows(IllegalArgumentException.class, () -> FollowRules.dedupeKey("broadcast", u, "artist", p, e, NOW));
	}

	@Test
	void capAndLowStockAndReminder() {
		assertTrue(FollowRules.underDailyCap(FollowRules.MAX_ALERTS_PER_DAY - 1));
		assertFalse(FollowRules.underDailyCap(FollowRules.MAX_ALERTS_PER_DAY));
		assertTrue(FollowRules.lowStock(9, 100));
		assertFalse(FollowRules.lowStock(10, 100));
		assertFalse(FollowRules.lowStock(0, 100));
		assertTrue(FollowRules.reminderDue(NOW.plusHours(23), NOW));
		assertFalse(FollowRules.reminderDue(NOW.plusHours(25), NOW));
		assertFalse(FollowRules.reminderDue(NOW.minusHours(1), NOW));
	}

	@Test
	void presaleWindowIsEnforced() {
		var p = new FollowRules.Presale(NOW.plusHours(1), NOW.plusDays(1));
		FollowRules.validatePresale(p, NOW);
		assertThrows(ApiException.class, () -> FollowRules.validatePresale(new FollowRules.Presale(NOW.plusDays(1), NOW.plusDays(1).plusMinutes(5)), NOW));
		assertThrows(ApiException.class, () -> FollowRules.validatePresale(new FollowRules.Presale(NOW.plusHours(1), NOW.plusDays(9)), NOW));
		assertEquals(FollowRules.Gate.NOT_YET, FollowRules.gate(p, NOW));
		assertEquals(FollowRules.Gate.FOLLOWERS_ONLY, FollowRules.gate(p, NOW.plusHours(2)));
		assertEquals(FollowRules.Gate.OPEN, FollowRules.gate(p, NOW.plusDays(2)));
		assertEquals(FollowRules.Gate.OPEN, FollowRules.gate(null, NOW));
		FollowRules.requireMayBuy(p, true, NOW.plusHours(2));
		assertThrows(ApiException.class, () -> FollowRules.requireMayBuy(p, false, NOW.plusHours(2)));
		assertThrows(ApiException.class, () -> FollowRules.requireMayBuy(p, true, NOW));
		FollowRules.requireMayBuy(p, false, NOW.plusDays(2));
	}
}

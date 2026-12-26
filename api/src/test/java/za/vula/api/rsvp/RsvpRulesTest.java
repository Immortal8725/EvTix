package za.vula.api.rsvp;

import static org.junit.jupiter.api.Assertions.*;

import java.time.OffsetDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;

class RsvpRulesTest {

	@Test
	void normalizesKindAndVisibilityDefaults() {
		assertEquals("PARTY", RsvpRules.normalizeKind(null));
		assertEquals("PARTY", RsvpRules.normalizeKind("party"));
		assertEquals("RESTAURANT", RsvpRules.normalizeKind("restaurant"));
		assertThrows(ApiException.class, () -> RsvpRules.normalizeKind("concert"));

		assertEquals("INVITE_ONLY", RsvpRules.normalizeVisibility(null, "PARTY"));
		assertEquals("PUBLIC", RsvpRules.normalizeVisibility(null, "RESTAURANT"));
		assertEquals("PUBLIC", RsvpRules.normalizeVisibility("public", "PARTY"));
		assertThrows(ApiException.class, () -> RsvpRules.normalizeVisibility("secret", "PARTY"));
	}

	@Test
	void validatesInviteOnlyAccessRules() {
		UUID host = UUID.randomUUID();
		UUID stranger = UUID.randomUUID();
		assertTrue(RsvpRules.canViewGathering("PUBLIC", host, "ABC123", null, false, null));
		assertTrue(RsvpRules.canViewGathering("INVITE_ONLY", host, "ABC123", host, false, null));
		assertTrue(RsvpRules.canViewGathering("INVITE_ONLY", host, "ABC123", stranger, true, null));
		assertTrue(RsvpRules.canViewGathering("INVITE_ONLY", host, "ABC123", stranger, false, "abc123"));
		assertFalse(RsvpRules.canViewGathering("INVITE_ONLY", host, "ABC123", stranger, false, "WRONG"));
		assertFalse(RsvpRules.canViewGathering("INVITE_ONLY", host, "ABC123", null, false, null));
	}

	@Test
	void enforcesSeatCapacity() {
		assertDoesNotThrow(() -> RsvpRules.requireSeatCapacity(6, 2, 8, "Table 1"));
		ApiException ex = assertThrows(ApiException.class, () -> RsvpRules.requireSeatCapacity(6, 3, 8, "Table 1"));
		assertTrue(ex.getMessage().contains("2 seats left"));
	}

	@Test
	void parsesDatesCleansHandlesAndFormatsInviteDm() {
		OffsetDateTime dt = RsvpRules.parseEventDate("2026-12-31T18:00");
		assertNotNull(dt);
		assertEquals(2026, dt.getYear());
		assertEquals("thabo.m", RsvpRules.cleanHandle("@Thabo.M "));
		assertEquals("", RsvpRules.cleanHandle("bad handle!"));

		String slug = RsvpRules.buildSlug("Thabo's 30th All-White Party");
		assertTrue(slug.startsWith("thabo-s-30th-all-white-party-"));

		String dm = RsvpRules.formatInviteDm("All-White Birthday", "Sandton Rooftop", "All White", "/rsvp/all-white?code=XYZ");
		assertTrue(dm.contains("All-White Birthday"));
		assertTrue(dm.contains("All White"));
		assertTrue(dm.contains("/rsvp/all-white?code=XYZ"));
	}
}

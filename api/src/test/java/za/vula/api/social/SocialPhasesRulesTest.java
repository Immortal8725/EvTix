package za.vula.api.social;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.common.HttpAccess;

class SocialPhasesRulesTest {
	@Test
	void ordersDmPairsDeterministicallyAndSetsInitialStatus() {
		UUID a = UUID.fromString("00000000-0000-0000-0000-000000000001");
		UUID b = UUID.fromString("ffffffff-ffff-ffff-ffff-ffffffffffff");
		assertArrayEquals(new UUID[] { a, b }, SocialPhasesRules.orderedPair(a, b));
		assertArrayEquals(new UUID[] { a, b }, SocialPhasesRules.orderedPair(b, a));
		assertThrows(ApiException.class, () -> SocialPhasesRules.orderedPair(a, a));

		assertEquals("ACTIVE", SocialPhasesRules.initialThreadStatus(true));
		assertEquals("REQUEST", SocialPhasesRules.initialThreadStatus(false));
	}

	@Test
	void validatesDmSquadAndCommunityInputs() {
		assertEquals("", SocialPhasesRules.validateMessageBody("   ", true));
		assertThrows(ApiException.class, () -> SocialPhasesRules.validateMessageBody("   ", false));

		assertEquals("Pretoria Friday Crew", SocialPhasesRules.validateSquadName("  Pretoria  Friday Crew "));
		assertThrows(ApiException.class, () -> SocialPhasesRules.validateSquadName("A"));
		assertEquals("GOING", SocialPhasesRules.validateRsvp("going"));
		assertThrows(ApiException.class, () -> SocialPhasesRules.validateRsvp("MAYBE"));

		assertEquals("CITY", SocialPhasesRules.validateCommunityCategory("city"));
		assertThrows(ApiException.class, () -> SocialPhasesRules.validateCommunityCategory("RANDOM"));
		assertEquals("pretoria-amapiano", SocialPhasesRules.slugifyCommunity("Pretoria Amapiano!"));

		assertEquals("CLOSE_FRIENDS", SocialPhasesRules.validateAttendanceVisibility("close_friends"));
		assertThrows(ApiException.class, () -> SocialPhasesRules.validateAttendanceVisibility("NOBODY"));
	}

	@Test
	void extractsUniqueMentionsAndIgnoresEmails() {
		List<String> mentions = SocialPhasesRules.extractMentions(
				"See you there @Lerato_Ndlovu and @thabo.m99! Not email@example.com or @lerato_ndlovu again.");
		assertEquals(List.of("lerato_ndlovu", "thabo.m99"), mentions);
	}

	@Test
	void publicCommunityAndSquadJoinEndpointsAreOpenForGet() {
		assertTrue(HttpAccess.openGet("/api/v1/communities"));
		assertTrue(HttpAccess.openGet("/api/v1/communities/pretoria-amapiano"));
		assertTrue(HttpAccess.openGet("/api/v1/communities/pretoria-amapiano/posts"));
		assertTrue(HttpAccess.openGet("/api/v1/squads/join/ABCD1234"));
		assertFalse(HttpAccess.openGet("/api/v1/messages/threads"));
		assertFalse(HttpAccess.openGet("/api/v1/squads"));
	}
}

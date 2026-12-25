package za.vula.api.service;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class EngagementNotificationRulesTest {
	@Test
	void emojiCharactersMatchTheReactionNames() {
		assertEquals("❤️", EngagementNotificationService.emojiChar("HEART"));
		assertEquals("🔥", EngagementNotificationService.emojiChar("fire"));
		assertEquals("👏", EngagementNotificationService.emojiChar("CLAP"));
		assertEquals("😂", EngagementNotificationService.emojiChar("LAUGH"));
		assertEquals("🙌", EngagementNotificationService.emojiChar("HYPE"));
		assertEquals("❤️", EngagementNotificationService.emojiChar(null));
	}

	@Test
	void snippetsAreTrimmedCollapsedAndCapped() {
		assertEquals("See you there!", EngagementNotificationService.snippet("  See   you\nthere! ", 80));
		assertEquals("", EngagementNotificationService.snippet(null, 80));
		String s = EngagementNotificationService.snippet("a".repeat(100), 20);
		assertEquals(20, s.length());
		assertTrue(s.endsWith("…"));
	}

	@Test
	void participantBatchIsCappedAtFifty() {
		assertEquals(50, EngagementNotificationService.PARTICIPANT_LIMIT);
	}
}

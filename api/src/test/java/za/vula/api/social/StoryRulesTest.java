package za.vula.api.social;

import static org.junit.jupiter.api.Assertions.*;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;

class StoryRulesTest {

	@Test
	void contentNeedsPhotoOrCaption() {
		assertThrows(ApiException.class, () -> StoryRules.validateContent(null, null));
		assertThrows(ApiException.class, () -> StoryRules.validateContent("  ", "   "));
		StoryRules.Content c = StoryRules.validateContent(null, "  Sunday service at 9  ");
		assertNull(c.imageUrl());
		assertEquals("Sunday service at 9", c.caption());
		StoryRules.Content p = StoryRules.validateContent("/api/v1/media/abc123.jpg", null);
		assertEquals("/api/v1/media/abc123.jpg", p.imageUrl());
	}

	@Test
	void captionIsCappedAt280() {
		assertEquals(280, StoryRules.validateContent(null, "a".repeat(280)).caption().length());
		assertThrows(ApiException.class, () -> StoryRules.validateContent(null, "a".repeat(281)));
	}

	@Test
	void imageUrlAllowsHttpHttpsAndUploadsOnly() {
		assertEquals("https://cdn.example.com/a.jpg", StoryRules.cleanImageUrl("https://cdn.example.com/a.jpg"));
		assertEquals("http://cdn.example.com/a.jpg", StoryRules.cleanImageUrl("http://cdn.example.com/a.jpg"));
		assertEquals("/api/v1/uploads/x/y.webp", StoryRules.cleanImageUrl("/api/v1/uploads/x/y.webp"));
		assertThrows(ApiException.class, () -> StoryRules.cleanImageUrl("javascript:alert(1)"));
		assertThrows(ApiException.class, () -> StoryRules.cleanImageUrl("data:image/png;base64,AAAA"));
		assertThrows(ApiException.class, () -> StoryRules.cleanImageUrl("/api/v1/media/../../secret"));
		assertThrows(ApiException.class, () -> StoryRules.cleanImageUrl("//evil.example.com/a.jpg"));
	}

	@Test
	void recurrenceRuleValidation() {
		assertEquals("NONE", StoryRules.validateRecurrenceRule(null));
		assertEquals("DAILY", StoryRules.validateRecurrenceRule("daily"));
		assertEquals("WEEKLY", StoryRules.validateRecurrenceRule(" Weekly "));
		assertThrows(ApiException.class, () -> StoryRules.validateRecurrenceRule("MONTHLY"));
	}

	@Test
	void weeklyDaysAreNormalisedAndDeduplicated() {
		assertEquals("FRI,SAT,SUN", StoryRules.validateRecurrenceDays("WEEKLY", "sun, fri,SAT,fri"));
		assertEquals("MON,WED", StoryRules.validateRecurrenceDays("WEEKLY", List.of("Wednesday", "monday", "MON")));
		assertThrows(ApiException.class, () -> StoryRules.validateRecurrenceDays("WEEKLY", ""));
		assertThrows(ApiException.class, () -> StoryRules.validateRecurrenceDays("WEEKLY", "FRI,FUN"));
		assertNull(StoryRules.validateRecurrenceDays("DAILY", "FRI"));
		assertNull(StoryRules.validateRecurrenceDays("NONE", (String) null));
	}

	@Test
	void weeklyScheduleMatchesSouthAfricanDays() {
		// 2026-12-25 is a Friday. 23:30 UTC Thursday is 01:30 Friday in SAST.
		ZonedDateTime fridayEarlySast = ZonedDateTime.of(2026, 12, 24, 23, 30, 0, 0, ZoneId.of("UTC"));
		assertTrue(StoryRules.isRecurringActiveOn("WEEKLY", "FRI,SAT,SUN", fridayEarlySast));
		ZonedDateTime thursday = ZonedDateTime.of(2026, 12, 24, 12, 0, 0, 0, StoryRules.SAST);
		assertFalse(StoryRules.isRecurringActiveOn("WEEKLY", "FRI,SAT,SUN", thursday));
		ZonedDateTime saturday = ZonedDateTime.of(2026, 12, 26, 8, 0, 0, 0, StoryRules.SAST);
		assertTrue(StoryRules.isRecurringActiveOn("WEEKLY", "FRI,SAT,SUN", saturday));
		ZonedDateTime sunday = ZonedDateTime.of(2026, 12, 27, 18, 0, 0, 0, StoryRules.SAST);
		assertTrue(StoryRules.isRecurringActiveOn("WEEKLY", "FRI,SAT,SUN", sunday));
		ZonedDateTime monday = ZonedDateTime.of(2026, 12, 28, 9, 0, 0, 0, StoryRules.SAST);
		assertFalse(StoryRules.isRecurringActiveOn("WEEKLY", "FRI,SAT,SUN", monday));
	}

	@Test
	void dailyIsAlwaysOnScheduleAndNoneNever() {
		for (int d = 21; d <= 28; d++) {
			ZonedDateTime t = ZonedDateTime.of(2026, 12, d, 10, 0, 0, 0, StoryRules.SAST);
			assertTrue(StoryRules.isRecurringActiveOn("DAILY", null, t));
			assertFalse(StoryRules.isRecurringActiveOn("NONE", null, t));
		}
	}

	@Test
	void emojiAndReplyValidation() {
		assertEquals("FIRE", StoryRules.validateEmoji("fire"));
		assertThrows(ApiException.class, () -> StoryRules.validateEmoji("SAD"));
		assertEquals("Amen", StoryRules.validateReply("  Amen "));
		assertThrows(ApiException.class, () -> StoryRules.validateReply(" "));
		assertThrows(ApiException.class, () -> StoryRules.validateReply("x".repeat(281)));
	}

	@Test
	void backgroundDefaultsToObsidianForTextStories() {
		assertEquals("obsidian", StoryRules.cleanBackground(null, false));
		assertEquals("gold", StoryRules.cleanBackground("GOLD", false));
		assertNull(StoryRules.cleanBackground("gold", true));
		assertThrows(ApiException.class, () -> StoryRules.cleanBackground("purple", false));
	}
}

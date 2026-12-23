package za.vula.api.attendance;

import static org.junit.jupiter.api.Assertions.*;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;

class SeriesRulesTest {
	private static final OffsetDateTime NOW = OffsetDateTime.of(2026, 10, 28, 9, 0, 0, 0, ZoneOffset.ofHours(2));
	private static final OffsetDateTime FIRST = OffsetDateTime.of(2026, 10, 29, 18, 0, 0, 0, ZoneOffset.ofHours(2));

	@Test
	void weeklyWithNoEndStopsAtRollingWindow() {
		List<OffsetDateTime> s = SeriesRules.occurrences("weekly", FIRST, null, null, NOW);
		assertEquals(8, s.size()); // 29 Oct .. 17 Dec, horizon is 23 Dec
		assertEquals(FIRST.plusWeeks(7).toInstant(), s.get(7).toInstant());
		assertTrue(s.stream().allMatch(t -> t.atZoneSameInstant(SeriesRules.SAST).getHour() == 18));
	}

	@Test
	void endDateCapsTheSeries() {
		assertEquals(3, SeriesRules.occurrences("weekly", FIRST, LocalDate.of(2026, 11, 12), null, NOW).size());
		assertEquals(5, SeriesRules.occurrences("daily", FIRST, LocalDate.of(2026, 11, 2), null, NOW).size());
	}

	@Test
	void customDatesKeepTimeOfDaySortedAndSkipJunk() {
		List<OffsetDateTime> s = SeriesRules.occurrences("dates", FIRST, null, "2026-11-20, nonsense,2026-11-05,2026-10-01", NOW);
		assertEquals(3, s.size());
		assertEquals(LocalDate.of(2026, 11, 5), s.get(1).toLocalDate());
		assertEquals(18, s.get(2).getHour());
	}

	@Test
	void customDatesBeyondWindowWaitForTheNightlyRoll() {
		assertEquals(1, SeriesRules.occurrences("dates", FIRST, null, "2027-06-01", NOW).size());
	}

	@Test
	void anOldSeriesRollsForwardWithoutConsumingItsLimitOnHistory() {
		OffsetDateTime oldWeekly = FIRST.minusYears(4);
		OffsetDateTime oldDaily = FIRST.minusYears(4);
		for (var rule : List.of("daily", "weekly")) {
			OffsetDateTime first = "weekly".equals(rule) ? oldWeekly : oldDaily;
			var days = SeriesRules.occurrences(rule, first, null, null, NOW);
			assertFalse(days.isEmpty());
			assertTrue(days.size() < SeriesRules.MAX_SESSIONS);
			assertTrue(days.getFirst().isAfter(NOW.minusDays(2)));
			assertTrue(days.stream().allMatch(t -> t.getHour() == 18));
			if ("weekly".equals(rule)) assertTrue(days.stream().allMatch(t -> t.getDayOfWeek() == first.getDayOfWeek()));
		}
	}

	@Test
	void sessionLengthAndPercent() {
		assertEquals(2, SeriesRules.length(FIRST, FIRST.plusHours(2)).toHours());
		assertEquals(24, SeriesRules.length(FIRST, FIRST.plusWeeks(6)).toHours());
		assertEquals(67, SeriesRules.percent(2, 3));
		assertEquals(0, SeriesRules.percent(0, 0));
	}
}

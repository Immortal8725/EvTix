package za.vula.api.insights;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;

class InsightsRulesTest {
	@Test
	void rateAndPercent() {
		assertEquals(4.2, InsightsRules.ratePerMinute(21, 5));
		assertEquals(0, InsightsRules.ratePerMinute(5, 0));
		assertEquals(12.5, InsightsRules.percent(1, 8));
		assertEquals(0, InsightsRules.percent(1, 0));
	}

	@Test
	void queueWarnings() {
		assertEquals("problem", InsightsRules.queueWarning(2, 2, 10, 2, 0));
		assertEquals("busy", InsightsRules.queueWarning(9, 4, 45, 0, 50));
		assertEquals("quiet", InsightsRules.queueWarning(0, 3, 0, 0, 40));
		assertNull(InsightsRules.queueWarning(3, 3, 15, 0, 60));
	}

	@Test
	void onlineAndActiveTime() {
		OffsetDateTime now = OffsetDateTime.now();
		assertTrue(InsightsRules.online(now.minusSeconds(40), now));
		assertFalse(InsightsRules.online(now.minusMinutes(5), now));
		assertFalse(InsightsRules.online(null, now));
		// 10 min working, a 1 h break, then 5 min more
		assertEquals(15, InsightsRules.activeMinutes(List.of(now, now.plusMinutes(10), now.plusMinutes(70), now.plusMinutes(75))));
	}

	@Test
	void retentionBounds() {
		assertEquals(365, InsightsRules.retention("365"));
		assertThrows(RuntimeException.class, () -> InsightsRules.retention(7));
		assertThrows(RuntimeException.class, () -> InsightsRules.retention("forever"));
	}

	@Test
	void csvAndMasking() {
		assertEquals("\"'=SUM(A1)\"", InsightsRules.csv("=SUM(A1)"));
		assertEquals("\"a \"\"b\"\"\"", InsightsRules.csv("a \"b\""));
		assertEquals("082***4567", InsightsRules.maskPhone("0821234567"));
		assertEquals("t***@x.co.za", InsightsService.maskEmail("thandi@x.co.za"));
	}
}

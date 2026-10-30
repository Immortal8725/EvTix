package za.vula.api.onsale;

import static org.junit.jupiter.api.Assertions.*;

import java.time.OffsetDateTime;
import java.util.*;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.ops.AlertRules;
import za.vula.api.ops.DegradeRules;
import za.vula.api.ops.DegradeState;
import za.vula.api.ops.RateWindow;

class OnSaleDefencesTest {
	final OffsetDateTime release = OffsetDateTime.parse("2026-11-01T10:00:00+02:00");

	@Test
	void waitingRoomOpensBeforeReleaseAndEarlyJoinersAreShuffled() {
		assertFalse(OnSaleRules.roomOpen(true, release, 20, release.minusMinutes(21)));
		assertTrue(OnSaleRules.roomOpen(true, release, 20, release.minusMinutes(20)));
		assertFalse(OnSaleRules.roomOpen(false, release, 20, release));
		assertTrue(OnSaleRules.early(release, release.minusSeconds(1)));
		assertFalse(OnSaleRules.early(release, release));
		Set<Integer> seen = new HashSet<>();
		for (int i = 0; i < 1000; i++) {
			int p = OnSaleRules.earlyPosition();
			assertTrue(p >= 1 && p < OnSaleRules.LATE_BASE);
			seen.add(p);
		}
		assertTrue(seen.size() > 990, "positions are random, not arrival order");
		assertTrue(OnSaleRules.latePosition(5) > OnSaleRules.LATE_BASE, "late joiners go behind everyone who waited");
		assertEquals(OnSaleRules.LATE_BASE + 8, OnSaleRules.latePosition(OnSaleRules.LATE_BASE + 7));
	}

	@Test
	void rateAndEta() {
		assertEquals(50, OnSaleRules.batchSize(300));
		assertEquals(1, OnSaleRules.batchSize(1));
		assertEquals(600, OnSaleRules.etaSeconds(3000, 300));
		assertEquals(0, OnSaleRules.etaSeconds(0, 300));
		OffsetDateTime now = OffsetDateTime.now();
		assertThrows(ApiException.class, () -> OnSaleRules.validate(now.plusMinutes(1), 20, 300, now));
		assertThrows(ApiException.class, () -> OnSaleRules.validate(now.plusHours(1), 200, 300, now));
		assertThrows(ApiException.class, () -> OnSaleRules.validate(now.plusHours(1), 20, 5, now));
		assertDoesNotThrow(() -> OnSaleRules.validate(now.plusHours(1), 20, 300, now));
	}

	@Test
	void forecastFlagsHotEvents() {
		var quiet = new DemandForecast.Signals(10, 0, 200, 50, 20, 500);
		var hot = new DemandForecast.Signals(800, 300, 5000, 2000, 400, 1000);
		assertFalse(DemandForecast.hot(quiet));
		assertTrue(DemandForecast.hot(hot));
		assertTrue(DemandForecast.hot(new DemandForecast.Signals(4000, 0, 0, 0, 0, 100_000)), "a big crowd is hot whatever the capacity");
		assertTrue(DemandForecast.suggestedRate(hot) >= 60 && DemandForecast.suggestedRate(hot) <= 3000);
	}

	@Test
	void alertsWarnBeforeLimits() {
		var calm = AlertRules.check(new AlertRules.Reading(200, 0.001, 2, 12, 10, 20));
		assertTrue(calm.isEmpty());
		var warm = AlertRules.check(new AlertRules.Reading(1500, 0.04, 9, 12, 80_000, 1100));
		assertEquals(5, warm.size());
		assertTrue(warm.stream().allMatch(a -> a.level().equals("warn")));
		var hot = AlertRules.check(new AlertRules.Reading(2500, 0.2, 12, 12, 0, 0));
		assertEquals(3, hot.stream().filter(a -> a.level().equals("critical")).count());
		assertTrue(AlertRules.shouldSend(null, 0, "warn", 1));
		assertFalse(AlertRules.shouldSend("warn", 1_000, "warn", 60_000));
		assertTrue(AlertRules.shouldSend("warn", 1_000, "critical", 60_000), "escalation is sent at once");
		assertTrue(AlertRules.shouldSend("warn", 0, "warn", 11 * 60_000));
	}

	@Test
	void readOnlyModeKeepsDoorAndSignInWorking() {
		assertFalse(DegradeRules.readOnly(1));
		assertTrue(DegradeRules.readOnly(2));
		assertTrue(DegradeState.allowedWrite("/api/v1/scan/validate"));
		assertTrue(DegradeState.allowedWrite("/api/v1/auth/otp"));
		assertFalse(DegradeState.allowedWrite("/api/v1/orders"));
		DegradeState d = new DegradeState();
		d.auto(true, "database slow");
		assertTrue(d.readOnly());
		assertEquals("database slow", d.reason());
		d.auto(false, "");
		assertFalse(d.readOnly());
	}

	@Test
	void rateWindowCountsLastMinute() {
		RateWindow w = new RateWindow(60);
		for (int i = 0; i < 100; i++) w.hit(1_000_000 + i * 10);
		assertEquals(100, w.count(1_001_000));
		assertEquals(0, w.count(1_000_000 + 61_000 + 1_000));
	}

	@Test
	void deviceTokensAreSignedAndExpire() {
		var props = TestProps.props();
		BotGuard g = new BotGuard(props);
		String tok = (String) g.issue().get("deviceToken");
		long now = System.currentTimeMillis() / 1000;
		assertNotNull(g.verify(tok, now));
		// Swap the last character for a different one (appending "0" was a no-op when it already ended in 0).
		char last = tok.charAt(tok.length() - 1);
		assertNull(g.verify(tok.substring(0, tok.length() - 1) + (last == '0' ? '1' : '0'), now), "tampered");
		assertNull(g.verify(tok, now + 31L * 86400), "expired");
		assertNull(g.verify("junk", now));
		assertNull(g.verify(null, now));
		for (int i = 0; i < 6; i++) assertFalse(g.over("dev:x", 6));
		assertTrue(g.over("dev:x", 6));
	}
}

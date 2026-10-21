package za.vula.api.security;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class OtpIpThrottleTest {
	@Test
	void oneNetworkGetsTwelveCodesPerTenMinutes() {
		OtpIpThrottle t = new OtpIpThrottle();
		long now = 1_000_000L;
		for (int i = 0; i < OtpIpThrottle.MAX_PER_WINDOW; i++) assertTrue(t.allow("1.2.3.4", now + i));
		assertFalse(t.allow("1.2.3.4", now + 100));
		assertTrue(t.allow("5.6.7.8", now + 100), "other networks are not affected");
		assertTrue(t.allow("1.2.3.4", now + OtpIpThrottle.WINDOW_MS + 50), "window slides");
	}
}

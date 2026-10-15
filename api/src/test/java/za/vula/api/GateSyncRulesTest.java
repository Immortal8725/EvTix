package za.vula.api;

import static org.junit.jupiter.api.Assertions.*;

import java.time.OffsetDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.common.GateSyncRules;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;

class GateSyncRulesTest {
	final OffsetDateTime now = OffsetDateTime.parse("2026-10-24T20:00:00Z");

	@Test
	void firstAdmitWinsAndLaterIsReentry() {
		assertEquals(GateSyncRules.Outcome.ADMIT, GateSyncRules.decide(false));
		assertEquals(GateSyncRules.Outcome.REENTRY, GateSyncRules.decide(true));
		assertTrue(GateSyncRules.incomingIsLater(now.minusMinutes(5), now));
		assertFalse(GateSyncRules.incomingIsLater(now, now.minusMinutes(5)));
		assertTrue(GateSyncRules.alertMessage("North", "South").contains("Check the guest at gate South"));
	}

	@Test
	void unbelievableDeviceTimesFallBackToReceiveTime() {
		assertEquals(now, GateSyncRules.effectiveTime(null, now));
		assertEquals(now, GateSyncRules.effectiveTime(now.plusHours(2), now));
		assertEquals(now, GateSyncRules.effectiveTime(now.minusDays(3), now));
		assertEquals(now.minusMinutes(30), GateSyncRules.effectiveTime(now.minusMinutes(30), now));
	}

	@Test
	void gateWorkNeedsAnEventGateSession() {
		UUID ev = UUID.randomUUID();
		AuthUser roleOnly = new AuthUser(UUID.randomUUID(), "SUPERVISOR", "0820000001", null, null, null);
		AuthUser assigned = new AuthUser(UUID.randomUUID(), "SUPERVISOR", "0820000001", UUID.randomUUID(), ev, "Main");
		assertThrows(ApiException.class, () -> AccessPolicy.requireGateSession(roleOnly));
		assertDoesNotThrow(() -> AccessPolicy.requireGateSession(assigned));
		assertTrue(AccessPolicy.assignedTo(assigned, ev));
		assertFalse(AccessPolicy.assignedTo(assigned, UUID.randomUUID()));
		assertFalse(AccessPolicy.assignedTo(roleOnly, ev));
	}
}

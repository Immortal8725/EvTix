package za.vula.api.transport;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class TransportRulesTest {
	@Test
	void masksPhonesForPopia() {
		assertEquals("082 *** **67", TransportRules.maskPhone("0821234567"));
		assertEquals("082 *** **67", TransportRules.maskPhone("+27 82 123 4567"));
		assertEquals("***", TransportRules.maskPhone("123"));
		assertEquals("", TransportRules.maskPhone(null));
	}

	@Test
	void seatLimitIsEnforced() {
		assertTrue(TransportRules.seatsFree(10, 8, 2));
		assertFalse(TransportRules.seatsFree(10, 9, 2));
		assertThrows(IllegalArgumentException.class, () -> TransportRules.bookingSeats(11));
		assertThrows(IllegalArgumentException.class, () -> TransportRules.routeSeats(0));
		assertEquals(new BigDecimal("300.00"), TransportRules.amount(new BigDecimal("150"), 2));
	}

	@Test
	void priceAndTimesAreChecked() {
		assertThrows(IllegalArgumentException.class, () -> TransportRules.price("-1"));
		assertThrows(IllegalArgumentException.class, () -> TransportRules.price("abc"));
		Instant end = Instant.parse("2026-12-05T22:00:00Z");
		assertThrows(IllegalArgumentException.class, () -> TransportRules.times(end, null, end));
		assertThrows(IllegalArgumentException.class,
				() -> TransportRules.times(end.minusSeconds(3600), end.minusSeconds(7200), end));
		assertDoesNotThrow(() -> TransportRules.times(end.minusSeconds(3600), end.plusSeconds(1800), end));
	}

	@Test
	void liftMatchingByArea() {
		assertTrue(TransportRules.sameArea("Soweto ", "soweto"));
		assertTrue(TransportRules.sameArea("Mitchells  Plain", "mitchells plain"));
		assertFalse(TransportRules.sameArea("Soweto", "Sandton"));
		assertEquals("rider", TransportRules.opposite("driver"));
		assertEquals("driver", TransportRules.kind(" Driver "));
		assertThrows(IllegalArgumentException.class, () -> TransportRules.kind("taxi"));
	}

	@Test
	void reportsHideAfterThree() {
		assertFalse(TransportRules.hideAfterReports(2));
		assertTrue(TransportRules.hideAfterReports(3));
		assertThrows(IllegalArgumentException.class, () -> TransportRules.reportReason(" "));
	}

	@Test
	void reminderWindow() {
		Instant end = Instant.parse("2026-12-05T22:00:00Z");
		assertTrue(TransportRules.reminderDue(end.minusSeconds(30 * 60), end));
		assertFalse(TransportRules.reminderDue(end.minusSeconds(60 * 60), end));
		assertFalse(TransportRules.reminderDue(end.plusSeconds(60), end));
	}

	@Test
	void rideLinks() {
		String there = TransportRules.uberLink("FNB Stadium", "Soccer City Ave, Johannesburg", new BigDecimal("-26.2348"),
				new BigDecimal("27.9826"), true);
		assertTrue(there.contains("pickup=my_location"));
		assertTrue(there.contains("dropoff[latitude]=-26.2348"));
		String home = TransportRules.uberLink("FNB Stadium", "Johannesburg", null, null, false);
		assertTrue(home.contains("pickup[nickname]=FNB+Stadium"));
		assertFalse(home.contains("my_location"));
		assertTrue(TransportRules.boltLink().startsWith("https://bolt.eu/"));
	}
}

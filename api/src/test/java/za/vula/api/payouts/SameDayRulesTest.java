package za.vula.api.payouts;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class SameDayRulesTest {
	private static BigDecimal r(String v) {
		return new BigDecimal(v);
	}

	@Test
	void reserveIsKeptBack() {
		assertEquals(r("900.00"), SameDayRules.available(r("1000"), r("10")));
		assertEquals(r("1000.00"), SameDayRules.available(r("1000"), r("0")));
		assertEquals(r("0.00"), SameDayRules.available(r("-5"), r("10")));
		// Rounding never pays out a cent of the reserve.
		assertEquals(r("89.99"), SameDayRules.available(r("99.99"), r("10")));
	}

	@Test
	void instantCostsOnePointFivePercentWithAFloor() {
		assertEquals(r("15.00"), SameDayRules.fee("instant", r("1000")));
		assertEquals(r("5.00"), SameDayRules.fee("instant", r("100")));
		assertEquals(r("0.00"), SameDayRules.fee("daily", r("1000")));
	}

	@Test
	void scheduleAndReserveAreValidated() {
		assertEquals("daily", SameDayRules.schedule(" Daily "));
		assertThrows(RuntimeException.class, () -> SameDayRules.schedule("hourly"));
		assertEquals(r("25.00"), SameDayRules.reservePct(r("25")));
		assertThrows(RuntimeException.class, () -> SameDayRules.reservePct(r("60")));
		assertThrows(RuntimeException.class, () -> SameDayRules.reservePct(r("-1")));
	}

	@Test
	void requestsAreChecked() {
		assertDoesNotThrow(() -> SameDayRules.checkRequest("instant", r("100"), r("900"), true));
		assertThrows(RuntimeException.class, () -> SameDayRules.checkRequest("instant", r("100"), r("900"), false), "bank must be verified");
		assertThrows(RuntimeException.class, () -> SameDayRules.checkRequest("daily", r("49"), r("900"), true), "R50 minimum");
		assertThrows(RuntimeException.class, () -> SameDayRules.checkRequest("daily", r("901"), r("900"), true), "not more than available");
		assertThrows(RuntimeException.class, () -> SameDayRules.checkRequest("weekly", r("100"), r("900"), true));
	}

	@Test
	void dailyFollowsTheCutOffAndSkipsWeekends() {
		// Thursday 10:00 SAST (08:00 UTC) -> same day 16:00 SAST.
		OffsetDateTime thuMorning = OffsetDateTime.of(2026, 10, 29, 8, 0, 0, 0, ZoneOffset.UTC);
		assertEquals(OffsetDateTime.of(2026, 10, 29, 14, 0, 0, 0, ZoneOffset.UTC).toInstant(), SameDayRules.arrives("daily", thuMorning).toInstant());
		// Friday 15:00 SAST -> Monday 16:00 SAST.
		OffsetDateTime friLate = OffsetDateTime.of(2026, 10, 30, 13, 0, 0, 0, ZoneOffset.UTC);
		assertEquals(OffsetDateTime.of(2026, 11, 2, 14, 0, 0, 0, ZoneOffset.UTC).toInstant(), SameDayRules.arrives("daily", friLate).toInstant());
		assertEquals(friLate, SameDayRules.arrives("instant", friLate));
	}

	@Test
	void mockTransferIsIdempotentAndMovesNoMoney() {
		var mock = new TransferProvider.Mock();
		var t = new TransferProvider.Transfer("req-1", "Nomsa", "470010", "1234567890", r("100"), "AZX1");
		var a = mock.send(t);
		var b = mock.send(t);
		assertEquals(a, b);
		assertEquals(1, mock.count());
		assertFalse(mock.live());
		assertEquals("mock", TransferProvider.fromEnv().name(), "no keys and not live -> mock");
	}
}

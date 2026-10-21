package za.vula.api.refunds;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import za.vula.api.payouts.PayoutService;

class RefundGuaranteeTest {
	static final ZoneOffset SAST = ZoneOffset.ofHours(2);

	@Test
	void fullRefundReturnsCashAndCreditSeparately() {
		RefundGuarantee.Split s = RefundGuarantee.full(new BigDecimal("372.5"), new BigDecimal("20"));
		assertEquals(new BigDecimal("372.50"), s.cash());
		assertEquals(new BigDecimal("20.00"), s.credit());
		assertEquals(new BigDecimal("0.00"), RefundGuarantee.full(null, null).cash());
	}

	@Test
	void tenBusinessDaysSkipWeekendsAndPublicHolidays() {
		// Fri 11 Dec 2026 -> skips weekends, 16 Dec (Day of Reconciliation), 25 and 26 Dec.
		OffsetDateTime from = OffsetDateTime.of(2026, 12, 11, 10, 0, 0, 0, SAST);
		assertEquals(LocalDate.of(2026, 12, 29), RefundGuarantee.expectedBy(from).toLocalDate());
		assertTrue(RefundGuarantee.isHoliday(LocalDate.of(2026, 4, 27)));
		// 2027-03-21 is a Sunday, so Monday 22 March is the holiday.
		assertTrue(RefundGuarantee.isHoliday(LocalDate.of(2027, 3, 22)));
		assertFalse(RefundGuarantee.isHoliday(LocalDate.of(2026, 10, 21)));
	}

	@Test
	void postponementWindowIsFourteenDaysButNeverPastTheNewDoors() {
		OffsetDateTime now = OffsetDateTime.of(2026, 10, 21, 12, 0, 0, 0, SAST);
		assertEquals(now.plusDays(14), RefundGuarantee.postponeWindow(now, now.plusDays(60)));
		assertEquals(now.plusDays(5), RefundGuarantee.postponeWindow(now, now.plusDays(5)));
		assertTrue(RefundGuarantee.postponedRefundOpen(now, now.plusDays(14), now.plusDays(13)));
		assertFalse(RefundGuarantee.postponedRefundOpen(now, now.plusDays(14), now.plusDays(15)));
		assertFalse(RefundGuarantee.postponedRefundOpen(null, null, now));
	}

	@Test
	void trackerShowsThreeSteps() {
		OffsetDateTime now = OffsetDateTime.now();
		List<Map<String, Object>> t = RefundGuarantee.timeline("approved", now, now.plusDays(14), null);
		assertEquals(3, t.size());
		assertEquals(Boolean.TRUE, t.get(1).get("done"));
		assertEquals(Boolean.FALSE, t.get(2).get("done"));
		assertEquals(Boolean.TRUE, RefundGuarantee.timeline("paid", now, now, now).get(2).get("done"));
	}

	@Test
	void statementCsvIsQuotedAndSafeFromFormulas() {
		Map<String, Object> row = new java.util.HashMap<>();
		row.put("title", "=HYPERLINK(\"x\")");
		row.put("gross", new BigDecimal("-5.00"));
		String csv = PayoutService.statementCsv(Map.of("events", List.of(row)));
		assertTrue(csv.contains("\"'=HYPERLINK(\"\"x\"\")\""), csv);
		assertTrue(csv.contains("\"-5.00\""), csv);
	}
}

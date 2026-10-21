package za.vula.api.refunds;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.MonthDay;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The Azantix refund guarantee, as plain rules.
 *
 * <ul>
 *   <li>Cancelled event: every paid order is refunded in full (ticket, fees and levy) without the buyer asking,
 *       as the CPA s17 / s47 spirit requires when the supplier cannot deliver. Azantix credit used goes back as credit.</li>
 *   <li>Postponed event: tickets stay valid for the new date, and the buyer may take a full refund until the window closes
 *       ({@value #POSTPONE_WINDOW_DAYS} days after the change is announced, and never after the new doors).</li>
 *   <li>Money is promised within {@value #PAY_WITHIN_BUSINESS_DAYS} business days (weekends and SA public holidays skipped).</li>
 * </ul>
 */
public final class RefundGuarantee {
	public static final int PAY_WITHIN_BUSINESS_DAYS = 10;
	public static final int POSTPONE_WINDOW_DAYS = 14;

	private static final Set<MonthDay> SA_HOLIDAYS = Set.of(MonthDay.of(1, 1), MonthDay.of(3, 21), MonthDay.of(4, 27),
			MonthDay.of(5, 1), MonthDay.of(6, 16), MonthDay.of(8, 9), MonthDay.of(9, 24), MonthDay.of(12, 16),
			MonthDay.of(12, 25), MonthDay.of(12, 26));

	private RefundGuarantee() {}

	public record Split(BigDecimal cash, BigDecimal credit) {}

	/** Full refund: what was paid in money comes back as money, Azantix credit used comes back as credit. */
	public static Split full(BigDecimal total, BigDecimal creditApplied) {
		BigDecimal cash = total == null ? BigDecimal.ZERO : total.max(BigDecimal.ZERO);
		BigDecimal credit = creditApplied == null ? BigDecimal.ZERO : creditApplied.max(BigDecimal.ZERO);
		return new Split(cash.setScale(2, java.math.RoundingMode.HALF_UP), credit.setScale(2, java.math.RoundingMode.HALF_UP));
	}

	public static boolean isHoliday(LocalDate d) {
		if (SA_HOLIDAYS.contains(MonthDay.from(d))) return true;
		// A public holiday on a Sunday moves to the Monday.
		return d.getDayOfWeek() == DayOfWeek.MONDAY && SA_HOLIDAYS.contains(MonthDay.from(d.minusDays(1)));
	}

	public static OffsetDateTime businessDaysAfter(OffsetDateTime from, int days) {
		OffsetDateTime d = from;
		int left = days;
		while (left > 0) {
			d = d.plusDays(1);
			DayOfWeek w = d.getDayOfWeek();
			if (w != DayOfWeek.SATURDAY && w != DayOfWeek.SUNDAY && !isHoliday(d.toLocalDate())) left--;
		}
		return d;
	}

	public static OffsetDateTime expectedBy(OffsetDateTime approvedAt) {
		return businessDaysAfter(approvedAt, PAY_WITHIN_BUSINESS_DAYS);
	}

	/** End of the postponement refund window: 14 days after the announcement, but never past the new start. */
	public static OffsetDateTime postponeWindow(OffsetDateTime announcedAt, OffsetDateTime newStart) {
		OffsetDateTime w = announcedAt.plusDays(POSTPONE_WINDOW_DAYS);
		return newStart != null && newStart.isBefore(w) ? newStart : w;
	}

	public static boolean postponedRefundOpen(OffsetDateTime postponedAt, OffsetDateTime windowUntil, OffsetDateTime now) {
		return postponedAt != null && windowUntil != null && now.isBefore(windowUntil);
	}

	/** Steps a buyer sees on the refund tracker. */
	public static List<Map<String, Object>> timeline(String status, OffsetDateTime created, OffsetDateTime expectedBy,
			OffsetDateTime paidAt) {
		List<Map<String, Object>> out = new ArrayList<>();
		out.add(step("Refund started", true, created));
		boolean approved = !"pending".equals(status) && !"rejected".equals(status);
		out.add(step("Approved", approved, approved ? created : null));
		boolean paid = "paid".equals(status);
		out.add(step(paid ? "Paid to you" : "Money on its way (by " + (expectedBy == null ? "soon" : expectedBy.toLocalDate()) + ")",
				paid, paid ? paidAt : expectedBy));
		return out;
	}

	private static Map<String, Object> step(String label, boolean done, OffsetDateTime at) {
		java.util.HashMap<String, Object> m = new java.util.HashMap<>();
		m.put("label", label);
		m.put("done", done);
		m.put("at", at);
		return m;
	}
}

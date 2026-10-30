package za.vula.api.payouts;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import za.vula.api.common.ApiException;

/** Same-day payout maths, kept pure so it is easy to test. All times are South African time. */
public final class SameDayRules {
	public static final ZoneId SA = ZoneId.of("Africa/Johannesburg");
	/** Daily payouts requested before 14:00 go out the same business day; later ones go the next business day. */
	public static final LocalTime DAILY_CUTOFF = LocalTime.of(14, 0);
	public static final BigDecimal INSTANT_PCT = new BigDecimal("1.50");
	public static final BigDecimal INSTANT_MIN_FEE = new BigDecimal("5.00");
	public static final BigDecimal MIN_PAYOUT = new BigDecimal("50.00");
	public static final BigDecimal MAX_RESERVE_PCT = new BigDecimal("50");
	public static final BigDecimal MIN_RESERVE_PCT = BigDecimal.ZERO;

	private SameDayRules() {}

	public static String schedule(String s) {
		String v = s == null ? "" : s.trim().toLowerCase();
		if (!v.equals("weekly") && !v.equals("daily") && !v.equals("instant")) {
			throw ApiException.bad("Choose weekly, daily or instant payouts");
		}
		return v;
	}

	public static BigDecimal reservePct(BigDecimal pct) {
		if (pct == null || pct.compareTo(MIN_RESERVE_PCT) < 0 || pct.compareTo(MAX_RESERVE_PCT) > 0) {
			throw ApiException.bad("Keep a reserve between 0% and 50%");
		}
		return pct.setScale(2, RoundingMode.HALF_UP);
	}

	/** What can be paid now: money owed less the reserve kept back for refunds and chargebacks. */
	public static BigDecimal available(BigDecimal owed, BigDecimal reservePct) {
		if (owed == null || owed.signum() <= 0) return BigDecimal.ZERO.setScale(2);
		BigDecimal keep = owed.multiply(reservePct.movePointLeft(2)).setScale(2, RoundingMode.UP);
		return owed.subtract(keep).max(BigDecimal.ZERO).setScale(2, RoundingMode.DOWN);
	}

	/** Instant payouts cost 1.5% (at least R5). Daily and weekly payouts are free. */
	public static BigDecimal fee(String speed, BigDecimal gross) {
		if (!"instant".equals(speed)) return BigDecimal.ZERO.setScale(2);
		BigDecimal f = gross.multiply(INSTANT_PCT.movePointLeft(2)).setScale(2, RoundingMode.HALF_UP);
		return f.max(INSTANT_MIN_FEE).min(gross);
	}

	public static void checkRequest(String speed, BigDecimal gross, BigDecimal available, boolean bankVerified) {
		if (!"daily".equals(speed) && !"instant".equals(speed)) throw ApiException.bad("Choose daily or instant");
		if (!bankVerified) throw ApiException.conflict("Your bank details must be verified before a payout");
		if (gross == null || gross.compareTo(MIN_PAYOUT) < 0) throw ApiException.bad("The smallest payout is R50");
		if (gross.compareTo(available) > 0) throw ApiException.bad("You can pay out up to R" + available + " right now");
	}

	/** When the money should land. Instant is now; daily follows the 14:00 cut-off and skips weekends. */
	public static OffsetDateTime arrives(String speed, OffsetDateTime now) {
		if ("instant".equals(speed)) return now;
		ZonedDateTime sa = now.atZoneSameInstant(SA);
		ZonedDateTime day = sa.toLocalTime().isBefore(DAILY_CUTOFF) ? sa : sa.plusDays(1);
		while (day.getDayOfWeek().getValue() >= 6) day = day.plusDays(1);
		ZonedDateTime when = day.toLocalDate().atTime(16, 0).atZone(SA);
		if (when.isBefore(sa)) when = sa;
		return when.toOffsetDateTime();
	}
}

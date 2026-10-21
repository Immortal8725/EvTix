package za.vula.api.onsale;

import java.security.SecureRandom;
import java.time.OffsetDateTime;

/**
 * Fair big on-sale rules. Everyone who joins the waiting room before the release gets a random place (a lottery), so
 * refreshing early or running bots buys nothing. People who arrive after the release queue behind them in arrival order.
 */
public final class OnSaleRules {
	public static final int LATE_BASE = 1_000_000_000;
	public static final int BATCH_SECONDS = 10;
	private static final SecureRandom RNG = new SecureRandom();

	private OnSaleRules() {}

	public static OffsetDateTime roomOpensAt(OffsetDateTime onsaleAt, int minutesBefore) {
		return onsaleAt.minusMinutes(Math.max(5, Math.min(minutesBefore, 120)));
	}

	public static boolean roomOpen(boolean big, OffsetDateTime onsaleAt, int minutesBefore, OffsetDateTime now) {
		return big && onsaleAt != null && !now.isBefore(roomOpensAt(onsaleAt, minutesBefore));
	}

	public static boolean early(OffsetDateTime onsaleAt, OffsetDateTime now) {
		return onsaleAt != null && now.isBefore(onsaleAt);
	}

	/** Random place in [1, LATE_BASE) for early joiners. */
	public static int earlyPosition() {
		return 1 + RNG.nextInt(LATE_BASE - 1);
	}

	public static int latePosition(int currentMax) {
		return Math.max(currentMax, LATE_BASE) + 1;
	}

	public static int batchSize(int admitPerMinute) {
		return Math.max(1, (int) Math.ceil(Math.max(1, admitPerMinute) * BATCH_SECONDS / 60.0));
	}

	public static long etaSeconds(long ahead, int admitPerMinute) {
		return (long) Math.ceil(Math.max(0, ahead) * 60.0 / Math.max(1, admitPerMinute));
	}

	public static void validate(OffsetDateTime onsaleAt, int minutesBefore, int admitPerMinute, OffsetDateTime now) {
		if (onsaleAt == null || !onsaleAt.isAfter(now.plusMinutes(5))) {
			throw za.vula.api.common.ApiException.bad("Set the release at least 5 minutes from now");
		}
		if (minutesBefore < 5 || minutesBefore > 120) throw za.vula.api.common.ApiException.bad("Open the waiting room 5 to 120 minutes before");
		if (admitPerMinute < 10 || admitPerMinute > 20_000) throw za.vula.api.common.ApiException.bad("Let in between 10 and 20 000 people a minute");
	}
}

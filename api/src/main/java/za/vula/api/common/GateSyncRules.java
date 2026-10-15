package za.vula.api.common;

import java.time.Duration;
import java.time.OffsetDateTime;

/**
 * Offline gates sync later, so two doors can each let the same ticket in. The server keeps the earliest
 * admit as the real one ("first admit wins") and flags every later admit as a re-entry for staff to check.
 */
public final class GateSyncRules {
	/** Device clocks drift; never trust a scan time more than this far in the future, or older than a day. */
	public static final Duration MAX_SKEW = Duration.ofMinutes(5);
	public static final Duration MAX_AGE = Duration.ofHours(24);

	private GateSyncRules() {}

	public enum Outcome { ADMIT, REENTRY }

	/** The scan time we record: the device's time when it is believable, otherwise the time it reached us. */
	public static OffsetDateTime effectiveTime(OffsetDateTime claimed, OffsetDateTime received) {
		if (claimed == null || claimed.isAfter(received.plus(MAX_SKEW)) || claimed.isBefore(received.minus(MAX_AGE))) {
			return received;
		}
		return claimed;
	}

	public static Outcome decide(boolean alreadyAdmitted) {
		return alreadyAdmitted ? Outcome.REENTRY : Outcome.ADMIT;
	}

	/** Which of the two admits is the later one (the one staff should check). */
	public static boolean incomingIsLater(OffsetDateTime firstAt, OffsetDateTime incomingAt) {
		return firstAt == null || incomingAt == null || !incomingAt.isBefore(firstAt);
	}

	public static String alertMessage(String firstGate, String laterGate) {
		String a = firstGate == null || firstGate.isBlank() ? "another gate" : "gate " + firstGate;
		String b = laterGate == null || laterGate.isBlank() ? "another gate" : "gate " + laterGate;
		return "Re-entry: this ticket was let in at " + a + " first and again at " + b + ". Check the guest at " + b + ".";
	}
}

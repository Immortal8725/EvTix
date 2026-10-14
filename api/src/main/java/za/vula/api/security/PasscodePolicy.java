package za.vula.api.security;

import java.time.Duration;
import java.time.OffsetDateTime;
import za.vula.api.common.ApiException;

/** 6-digit passcode rules: bcrypt-hashed, 5 wrong tries locks it for 30 minutes. */
public final class PasscodePolicy {
	private PasscodePolicy() {}

	public static final int MAX_FAILURES = 5;
	public static final Duration LOCKOUT = Duration.ofMinutes(30);

	/** Rejects anything that isn't 6 digits, plus the obvious ones (000000, 123456, 111111 ...). */
	public static String validate(String raw) {
		if (raw == null || !raw.matches("\\d{6}")) {
			throw ApiException.bad("Your passcode must be exactly 6 digits");
		}
		if (raw.chars().distinct().count() == 1 || "123456".equals(raw) || "654321".equals(raw)
				|| "012345".equals(raw) || "987654".equals(raw)) {
			throw ApiException.bad("That passcode is too easy to guess. Choose another.");
		}
		return raw;
	}

	public static boolean locked(OffsetDateTime lockedUntil, OffsetDateTime now) {
		return lockedUntil != null && lockedUntil.isAfter(now);
	}

	/** Failures after this wrong attempt; returns lock-until time when the limit is hit, else null. */
	public static OffsetDateTime lockAfter(int failuresNow, OffsetDateTime now) {
		return failuresNow >= MAX_FAILURES ? now.plus(LOCKOUT) : null;
	}
}

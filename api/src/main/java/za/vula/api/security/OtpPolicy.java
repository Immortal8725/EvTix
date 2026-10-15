package za.vula.api.security;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Map;
import org.springframework.security.crypto.password.PasswordEncoder;
import za.vula.api.common.ApiException;

/**
 * One-time codes expire, are rate-limited, and are never returned or logged.
 */
public final class OtpPolicy {
	public static final Duration CODE_TTL = Duration.ofMinutes(5);
	public static final Duration REQUEST_GAP = Duration.ofSeconds(60);
	public static final Duration REQUEST_WINDOW = Duration.ofMinutes(15);
	public static final int MAX_REQUESTS = 5;
	public static final int MAX_ATTEMPTS = 3;
	public static final Duration LOCKOUT = Duration.ofMinutes(30);

	private static final SecureRandom RANDOM = new SecureRandom();

	private OtpPolicy() {}

	/** Fixed code for demo/test servers only. Never used when the environment counts as production. */
	public static final String DEMO_CODE = "123456";

	public static String newCode(String env, boolean demo) {
		if (demo && !za.vula.api.config.StartupGuard.isProduction(env)) {
			return DEMO_CODE;
		}
		return newCode();
	}

	public static String newCode() {
		return String.format("%06d", RANDOM.nextInt(1_000_000));
	}

	/** Text safe to store or log. It never contains the code. */
	public static String deliveryNotice() {
		return "Your Azantix sign-in code was sent by SMS. It expires in 5 minutes.";
	}

	public static Map<String, Object> publicResponse(String phone) {
		Map<String, Object> res = new HashMap<>();
		res.put("message", "OTP sent by SMS");
		res.put("expiresIn", CODE_TTL.toSeconds());
		res.put("phone", phone);
		return res;
	}

	public static void assertNotLogged(String message, String code) {
		if (code != null && !code.isBlank() && message != null && message.contains(code)) {
			throw new IllegalStateException("One-time code must not be logged");
		}
	}

	/** Normalises the channel Verify used (null when nothing was sent). */
	public static String verifyChannel(String channel) {
		return channel == null || channel.isBlank() ? null : channel;
	}

	public static boolean matches(PasswordEncoder encoder, String raw, String hash) {
		if (raw == null || raw.isBlank() || hash == null || hash.isBlank()) {
			return false;
		}
		return encoder.matches(raw, hash);
	}

	public static void assertCanRequest(long sentInGap, long sentInWindow) {
		if (sentInGap > 0) {
			throw ApiException.tooMany("Wait 60 seconds before requesting another OTP");
		}
		if (sentInWindow >= MAX_REQUESTS) {
			throw ApiException.tooMany("Too many codes requested. Try again later.");
		}
	}

	public static void assertNotLocked(int attempts, OffsetDateTime issuedAt, OffsetDateTime now) {
		if (attempts >= MAX_ATTEMPTS && issuedAt != null && issuedAt.plus(LOCKOUT).isAfter(now)) {
			throw ApiException.tooMany("Too many attempts. Wait 30 minutes.");
		}
	}

	public static void assertUsable(OffsetDateTime expiresAt, int attempts, OffsetDateTime now) {
		if (attempts >= MAX_ATTEMPTS) {
			throw ApiException.forbidden("Too many attempts. Wait 30 minutes.");
		}
		if (expiresAt == null || !expiresAt.isAfter(now)) {
			throw ApiException.unauthorized("OTP expired. Request a new one.");
		}
	}
}

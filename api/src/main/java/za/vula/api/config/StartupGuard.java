package za.vula.api.config;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Refuses to start a production API with missing or public dev secrets, or with demo mode on.
 *
 * <p>Fail closed: anything other than an explicit development environment (VULA_ENV=development,
 * dev, local or test, which the {@code dev} Spring profile sets) counts as production.
 */
public final class StartupGuard {
	public static final String DEV_JWT_SECRET = "vula-dev-jwt-secret-change-me-32b-min!!";
	public static final String DEV_QR_SECRET = "vula-dev-qr-hmac-secret-change-me";
	public static final int MIN_SECRET_BYTES = 32;
	private static final Set<String> DEV_ENVS = Set.of("development", "dev", "local", "test");

	private StartupGuard() {}

	public static boolean isProduction(String env) {
		return env == null || !DEV_ENVS.contains(env.trim().toLowerCase(Locale.ROOT));
	}

	/** Every reason this configuration must not run. Empty means it is safe to start. */
	public static List<String> problems(String env, String jwtSecret, String qrSecret, boolean demo) {
		List<String> out = new ArrayList<>();
		if (!isProduction(env)) {
			if (jwtSecret == null || jwtSecret.isBlank()) out.add("JWT_SECRET is missing");
			if (qrSecret == null || qrSecret.isBlank()) out.add("QR_HMAC_SECRET is missing");
			return out;
		}
		secret(out, "JWT_SECRET", jwtSecret, DEV_JWT_SECRET);
		secret(out, "QR_HMAC_SECRET", qrSecret, DEV_QR_SECRET);
		if (jwtSecret != null && qrSecret != null && !jwtSecret.isBlank() && jwtSecret.equals(qrSecret)) {
			out.add("JWT_SECRET and QR_HMAC_SECRET must be different");
		}
		if (demo) {
			out.add("VULA_DEMO must be off in production (demo seed accounts and demo flows are dev-only)");
		}
		return out;
	}

	private static void secret(List<String> out, String name, String value, String devDefault) {
		if (value == null || value.isBlank()) {
			out.add(name + " is missing");
		} else if (value.contains("change-me") || value.equals(devDefault)) {
			out.add(name + " is still the public dev default");
		} else if (value.getBytes(StandardCharsets.UTF_8).length < MIN_SECRET_BYTES) {
			out.add(name + " must be at least " + MIN_SECRET_BYTES + " bytes");
		}
	}

	public static void check(String env, String jwtSecret, String qrSecret, boolean demo) {
		List<String> p = problems(env, jwtSecret, qrSecret, demo);
		if (!p.isEmpty()) {
			throw new IllegalStateException("Refusing to start Azantix API (" + (isProduction(env) ? "production" : env)
					+ "): " + String.join("; ", p)
					+ ". For local dev use scripts/dev.sh or SPRING_PROFILES_ACTIVE=dev.");
		}
	}
}

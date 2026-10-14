package za.vula.api.payments;

import java.security.SecureRandom;
import java.util.HexFormat;
import za.vula.api.config.StartupGuard;
import za.vula.api.config.VulaProperties;

/**
 * Test-server card simulation. It stands in for the Peach card provider only when the server runs in demo mode
 * in a dev, local or test environment. Production never enables it (and StartupGuard refuses demo in production).
 * It does not mark orders paid: the "Pay" button produces a signed Peach-style webhook that goes through the same
 * verification and settlement path as a real provider.
 */
public final class SimulatedPay {
	public static final String REF_PREFIX = "sim_";
	private static final SecureRandom RANDOM = new SecureRandom();
	private static final String BOOT_SECRET = HexFormat.of().formatHex(bytes(32));

	private SimulatedPay() {}

	public static boolean enabled(String env, boolean demo) {
		return demo && !StartupGuard.isProduction(env);
	}

	public static boolean enabled(VulaProperties props) {
		return props != null && enabled(props.env(), props.demo());
	}

	/** Simulation applies only when real Peach keys are not configured. */
	public static boolean active(VulaProperties props) {
		return enabled(props) && (props.payments() == null || !props.payments().peachLive());
	}

	public static String newRef() {
		return REF_PREFIX + HexFormat.of().formatHex(bytes(12));
	}

	/** Webhook secret used to sign simulated webhooks when no Peach secret is configured. */
	public static String bootSecret() {
		return BOOT_SECRET;
	}

	private static byte[] bytes(int n) {
		byte[] b = new byte[n];
		RANDOM.nextBytes(b);
		return b;
	}
}

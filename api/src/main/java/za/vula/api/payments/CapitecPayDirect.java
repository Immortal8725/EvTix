package za.vula.api.payments;

import java.math.BigDecimal;
import java.util.Optional;

/**
 * Seam for a direct Capitec Pay integration. Capitec publishes no public merchant API: it is reached through an
 * enabled payment provider (Peach, Stitch, Paystack, EBANX and others), each with its own contract after onboarding.
 * So nothing here talks to Capitec yet. When Capitec (or a chosen provider) supplies the merchant spec, implement
 * {@link Client} and return it from {@link #client()}. Until then "capitec" always goes through Peach.
 *
 * <p>CAPITEC_PAY_DIRECT=true only switches the direct path on once a real client exists; with the stub it is ignored.
 */
public final class CapitecPayDirect {
	private CapitecPayDirect() {}

	/** What a direct Capitec Pay client must do: start an in-app approval by cellphone, then report its status. */
	public interface Client {
		/** Starts the approval; returns the provider reference. The buyer has about five minutes to approve in the app. */
		String start(String merchantReference, BigDecimal amount, String cellphone);

		/** "pending", "completed" or "failed". */
		String status(String providerReference);
	}

	public static boolean flagOn() {
		return "true".equalsIgnoreCase(System.getenv("CAPITEC_PAY_DIRECT"));
	}

	/** No direct client is wired in yet. */
	public static Optional<Client> client() {
		return Optional.empty();
	}

	public static boolean configured() {
		return flagOn() && client().isPresent();
	}
}

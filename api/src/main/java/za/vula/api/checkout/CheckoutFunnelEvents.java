package za.vula.api.checkout;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.UUID;

/** Published by checkout and payment code. Handled after commit, so tracking can never roll back a payment. */
public final class CheckoutFunnelEvents {
	private CheckoutFunnelEvents() {
	}

	public record Started(UUID orderId) {
	}

	public record Redirected(UUID orderId, String provider, String providerRef) {
	}

	public record Settled(UUID orderId, boolean ok, String provider, String channel, String reason, JsonNode paystackData) {
	}
}

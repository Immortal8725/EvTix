package za.vula.api.payments;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/** Checkout response when merchant keys are absent. Nothing here marks an order paid. */
public final class PaymentCheckout {
	public static final String NOT_CONFIGURED = "Payment is not configured";

	private PaymentCheckout() {}

	public static Map<String, Object> unconfigured(UUID orderId, PaymentRail rail) {
		Map<String, Object> out = new HashMap<>();
		out.put("orderId", orderId);
		out.put("rail", rail == null ? "" : rail.name().toLowerCase());
		out.put("configured", false);
		out.put("live", false);
		out.put("paid", false);
		out.put("status", "unpaid");
		out.put("message", NOT_CONFIGURED);
		out.put("checkoutUrl", "/pay/" + orderId + "?unconfigured=1");
		return out;
	}
}

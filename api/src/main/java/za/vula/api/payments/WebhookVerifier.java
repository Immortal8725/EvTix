package za.vula.api.payments;

import za.vula.api.common.ApiException;
import za.vula.api.common.Util;

public final class WebhookVerifier {
	private WebhookVerifier() {}

	public static void peach(String secret, String rawBody, String signatureHeader) {
		if (secret == null || secret.isBlank()) {
			throw ApiException.unauthorized("Peach webhook secret is not configured");
		}
		if (signatureHeader == null || signatureHeader.isBlank()) {
			throw ApiException.unauthorized("Missing Peach signature");
		}
		String expected = Util.hmacSha256(secret, rawBody == null ? "" : rawBody);
		String got = signatureHeader.trim();
		if (got.startsWith("sha256=")) {
			got = got.substring(7);
		}
		if (!Util.timingSafeEq(expected.toLowerCase(), got.toLowerCase())) {
			throw ApiException.unauthorized("Invalid Peach signature");
		}
	}

	public static void paystack(String secret, String rawBody, String signatureHeader) {
		if (secret == null || secret.isBlank()) {
			throw ApiException.unauthorized("Paystack secret is not configured");
		}
		if (signatureHeader == null || signatureHeader.isBlank()) {
			throw ApiException.unauthorized("Missing x-paystack-signature");
		}
		String expected = Util.hmacSha512(secret, rawBody == null ? "" : rawBody);
		if (!Util.timingSafeEq(expected.toLowerCase(), signatureHeader.trim().toLowerCase())) {
			throw ApiException.unauthorized("Invalid Paystack signature");
		}
	}

	public static void mpesa(String sharedSecret, String provided) {
		if (sharedSecret == null || sharedSecret.isBlank()) {
			return;
		}
		if (provided == null || !Util.timingSafeEq(sharedSecret, provided)) {
			throw ApiException.unauthorized("Invalid M-Pesa callback secret");
		}
	}
}

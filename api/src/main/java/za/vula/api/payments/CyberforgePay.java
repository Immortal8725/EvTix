package za.vula.api.payments;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Client for Cyberforge Pay (Immortal8725/CYBERFORGE-pay, branch test/sandbox-ci, draft PR #3).
 *
 * Contract used:
 * - Tenant auth is a tenant API key (cfp_test_... or cfp_live_...) sent as a bearer token. POST needs payments.write,
 *   GET needs payments.read, refunds need refunds.write.
 * - POST /v1/payments, header Idempotency-Key, body {externalRef, amount, currency "ZAR", email, returnUrl?}.
 *   Response {action: checkout URL, formFields: {}, paymentId, status, reference}.
 *   The same externalRef while PENDING or FAILED returns the existing payment.
 * - GET /v1/payments/{id} and GET /v1/payments?externalRef=... return {id, externalRef, status, amount, currency}.
 *   A PENDING or FAILED payment older than about 30 seconds is checked with Paystack during the lookup.
 * - POST /v1/payments/{id}/refunds, header Idempotency-Key, body {amount?, reason?}.
 * - Cyberforge Pay sends signed merchant webhooks (CFP-Signature, CFP-Event-Id) to the tenant endpoint.
 */
public final class CyberforgePay {
	private static final ObjectMapper JSON = new ObjectMapper();
	private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

	private CyberforgePay() {
	}

	public record Config(String baseUrl, String tenantId, String token, boolean fallback) {
		public boolean configured() {
			return notBlank(baseUrl) && notBlank(token);
		}
	}

	public record Checkout(String url, String paymentId, String status, String reference) {
	}

	public record Status(String id, String externalRef, String status, BigDecimal amount, String currency) {
		public boolean paid() {
			return "PAID".equalsIgnoreCase(status);
		}
	}

	public record Refund(String id, String status) {
	}

	/** Cyberforge Pay could not be reached or answered with a server error. */
	public static class Unavailable extends RuntimeException {
		public Unavailable(String message) {
			super(message);
		}
	}

	/** Cyberforge Pay refused the request (4xx). */
	public static class Refused extends RuntimeException {
		public final int status;

		public Refused(int status) {
			super("Cyberforge Pay refused the request (" + status + ")");
			this.status = status;
		}
	}

	public static Config fromEnv() {
		return new Config(trim(env("CYBERFORGE_PAY_BASE_URL")), trim(env("CYBERFORGE_PAY_TENANT_ID")),
				trim(env("CYBERFORGE_PAY_API_KEY")), "true".equalsIgnoreCase(trim(env("CYBERFORGE_PAY_FALLBACK"))));
	}

	/** True when PAYMENTS_PRIMARY_PROVIDER=cyberforge. Anything else keeps the current routing. */
	public static boolean primary() {
		return "cyberforge".equalsIgnoreCase(trim(env("PAYMENTS_PRIMARY_PROVIDER")));
	}

	/**
	 * Creates the payment, or returns the existing checkout for this order. The idempotency key is the order id,
	 * so the payment can later be found with GET /v1/payments/by-key/{orderId}.
	 */
	public static Checkout initiate(Config c, UUID orderId, BigDecimal amount, String email, String returnUrl) {
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("externalRef", orderId.toString());
		body.put("amount", amount.setScale(2, java.math.RoundingMode.HALF_UP));
		body.put("currency", "ZAR");
		body.put("email", email);
		if (returnUrl != null && !returnUrl.isBlank()) {
			body.put("returnUrl", returnUrl);
		}
		JsonNode n = send(c, "POST", "/v1/payments", orderId.toString(), body);
		String url = n.path("action").asText("");
		if (url.isBlank()) {
			throw new Unavailable("Cyberforge Pay did not return a checkout URL");
		}
		String paymentId = n.path("paymentId").asText(null);
		return new Checkout(url, paymentId == null || paymentId.isBlank() ? null : paymentId, n.path("status").asText(null),
				n.path("reference").asText(null));
	}

	private static Status status(JsonNode n) {
		return new Status(n.path("id").asText(null), n.path("externalRef").asText(null), n.path("status").asText(""),
				n.hasNonNull("amount") ? new BigDecimal(n.get("amount").asText()) : null, n.path("currency").asText(null));
	}

	/** Status by the Cyberforge Pay payment id. */
	public static Status statusById(Config c, String paymentId) {
		return status(send(c, "GET", "/v1/payments/" + UUID.fromString(paymentId), null, null));
	}

	/** Status by the Azantix order id, which is sent as externalRef. */
	public static Status statusByOrder(Config c, UUID orderId) {
		return status(send(c, "GET", "/v1/payments?externalRef="
				+ java.net.URLEncoder.encode(orderId.toString(), java.nio.charset.StandardCharsets.UTF_8), null, null));
	}

	/**
	 * Looks the payment up by the stored Cyberforge Pay payment id when there is one, otherwise by externalRef.
	 * Payments started before payment ids were stored have the order id as providerRef.
	 */
	public static Status lookup(Config c, UUID orderId, String storedPaymentId) {
		if (storedPaymentId != null && !storedPaymentId.isBlank() && !storedPaymentId.equals(orderId.toString())) {
			try {
				return statusById(c, storedPaymentId);
			} catch (IllegalArgumentException notAnId) {
				// fall through to the externalRef lookup
			}
		}
		return statusByOrder(c, orderId);
	}

	public static String webhookSecret() {
		return trim(env("CYBERFORGE_PAY_WEBHOOK_SECRET"));
	}

	static final long TOLERANCE_SECONDS = 300;

	/**
	 * Verifies CFP-Signature: t=<unix seconds>,v1=<hex>[,v1=<hex>]. v1 is HMAC-SHA256 of "<t>.<raw body>" keyed with the
	 * webhook secret. The timestamp must be within 5 minutes of now.
	 */
	public static boolean verifySignature(String secret, String header, byte[] body, long nowSeconds) {
		if (secret == null || secret.isBlank() || header == null || body == null) {
			return false;
		}
		Long t = null;
		java.util.List<String> signatures = new java.util.ArrayList<>();
		for (String part : header.split(",")) {
			String[] kv = part.trim().split("=", 2);
			if (kv.length != 2) {
				continue;
			}
			if ("t".equals(kv[0])) {
				try {
					t = Long.parseLong(kv[1].trim());
				} catch (NumberFormatException e) {
					return false;
				}
			} else if ("v1".equals(kv[0])) {
				signatures.add(kv[1].trim().toLowerCase());
			}
		}
		if (t == null || signatures.isEmpty() || Math.abs(nowSeconds - t) > TOLERANCE_SECONDS) {
			return false;
		}
		try {
			javax.crypto.Mac mac = javax.crypto.Mac.getInstance("HmacSHA256");
			mac.init(new javax.crypto.spec.SecretKeySpec(secret.getBytes(java.nio.charset.StandardCharsets.UTF_8), "HmacSHA256"));
			byte[] prefix = (t + ".").getBytes(java.nio.charset.StandardCharsets.UTF_8);
			mac.update(prefix);
			String expected = java.util.HexFormat.of().formatHex(mac.doFinal(body));
			boolean ok = false;
			for (String s : signatures) {
				ok |= java.security.MessageDigest.isEqual(expected.getBytes(java.nio.charset.StandardCharsets.US_ASCII),
						s.getBytes(java.nio.charset.StandardCharsets.US_ASCII));
			}
			return ok;
		} catch (java.security.GeneralSecurityException e) {
			return false;
		}
	}

	public static Refund refund(Config c, String paymentId, BigDecimal amount, String reason, String idempotencyKey) {
		Map<String, Object> body = new LinkedHashMap<>();
		if (amount != null) {
			body.put("amount", amount.setScale(2, java.math.RoundingMode.HALF_UP));
		}
		if (reason != null) {
			body.put("reason", reason.length() > 255 ? reason.substring(0, 255) : reason);
		}
		JsonNode n = send(c, "POST", "/v1/payments/" + paymentId + "/refunds", idempotencyKey, body);
		return new Refund(n.path("id").asText(null), n.path("status").asText(""));
	}

	private static JsonNode send(Config c, String method, String path, String idempotencyKey, Map<String, Object> body) {
		try {
			HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(c.baseUrl().replaceAll("/+$", "") + path))
					.timeout(Duration.ofSeconds(15))
					.header("Authorization", "Bearer " + c.token())
					.header("Accept", "application/json");
			if (idempotencyKey != null) {
				b.header("Idempotency-Key", idempotencyKey);
			}
			if ("POST".equals(method)) {
				b.header("Content-Type", "application/json")
						.POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body == null ? Map.of() : body)));
			} else {
				b.GET();
			}
			HttpResponse<String> res = HTTP.send(b.build(), HttpResponse.BodyHandlers.ofString());
			int code = res.statusCode();
			if (code >= 500 || code == 429) {
				throw new Unavailable("Cyberforge Pay answered " + code);
			}
			if (code >= 400) {
				throw new Refused(code);
			}
			return JSON.readTree(res.body() == null || res.body().isBlank() ? "{}" : res.body());
		} catch (Unavailable | Refused e) {
			throw e;
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new Unavailable("Cyberforge Pay request interrupted");
		} catch (Exception e) {
			throw new Unavailable("Cyberforge Pay could not be reached");
		}
	}

	/** Environment variable, or a system property of the same name (used by tests). */
	private static String env(String name) {
		String v = System.getenv(name);
		return v != null ? v : System.getProperty(name);
	}

	private static String trim(String s) {
		return s == null ? "" : s.trim();
	}

	private static boolean notBlank(String s) {
		return s != null && !s.isBlank();
	}
}

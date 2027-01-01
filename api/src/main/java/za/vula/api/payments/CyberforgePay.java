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
 * - Tenant auth is an OAuth2 bearer JWT with a tenant_id claim. POST needs SCOPE_payments.write,
 *   GET needs SCOPE_payments.read, refunds need SCOPE_refunds.write.
 * - POST /v1/payments, header Idempotency-Key, body {externalRef, amount, currency "ZAR", email}.
 *   Response {action: checkout URL, formFields: {}}. The response has no payment id.
 *   The same externalRef while PENDING returns the existing checkout.
 * - GET /v1/payments/by-key/{key} and GET /v1/payments/{id} return {id, externalRef, status, amount, currency}.
 *   by-key only accepts a UUID key.
 * - POST /v1/payments/{id}/refunds, header Idempotency-Key, body {amount?, reason?}.
 * - There is no merchant webhook from Cyberforge Pay to tenants, so Azantix verifies by status lookup.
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

	public record Checkout(String url) {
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
	public static Checkout initiate(Config c, UUID orderId, BigDecimal amount, String email) {
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("externalRef", orderId.toString());
		body.put("amount", amount.setScale(2, java.math.RoundingMode.HALF_UP));
		body.put("currency", "ZAR");
		body.put("email", email);
		JsonNode n = send(c, "POST", "/v1/payments", orderId.toString(), body);
		String url = n.path("action").asText("");
		if (url.isBlank()) {
			throw new Unavailable("Cyberforge Pay did not return a checkout URL");
		}
		return new Checkout(url);
	}

	public static Status statusByOrder(Config c, UUID orderId) {
		JsonNode n = send(c, "GET", "/v1/payments/by-key/" + orderId, null, null);
		return new Status(n.path("id").asText(null), n.path("externalRef").asText(null), n.path("status").asText(""),
				n.hasNonNull("amount") ? new BigDecimal(n.get("amount").asText()) : null, n.path("currency").asText(null));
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

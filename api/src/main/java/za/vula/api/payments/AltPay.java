package za.vula.api.payments;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import za.vula.api.common.ApiException;
import za.vula.api.common.Util;

/**
 * Cash-at-shop vouchers and buy-now-pay-later, each behind a small provider interface. A method is offered only when
 * its keys are set (or on the demo server, where the mock stands in). Real providers are reached through one HTTPS
 * adapter configured by env, so switching between e.g. Pay@ / EasyPay (cash) or Payflex / PayJustNow (BNPL) is a
 * config change plus a field mapping check against the provider's sandbox.
 */
public final class AltPay {
	private AltPay() {}

	/** Cash at a till: the buyer gets a reference/barcode, pays at Shoprite, Pick n Pay, PEP etc., and the provider calls back. */
	public interface CashVoucherProvider {
		String name();

		CashVoucher create(UUID orderId, BigDecimal amount, String buyerPhone);
	}

	public record CashVoucher(String reference, String barcode, OffsetDateTime expiresAt, String instructions) {
	}

	/** Buy now, pay later: the buyer is redirected to the provider, which approves and pays Azantix in full upfront. */
	public interface BnplProvider {
		String name();

		BnplCheckout start(UUID orderId, BigDecimal amount, String returnUrl, String cancelUrl);
	}

	public record BnplCheckout(String reference, String redirectUrl, int instalments) {
	}

	public static final BigDecimal BNPL_MIN = new BigDecimal("300.00");
	public static final int CASH_EXPIRY_HOURS = 48;

	static String env(Function<String, String> e, String k) {
		String v = e.apply(k);
		return v == null || v.isBlank() ? null : v.trim();
	}

	public static boolean cashConfigured(Function<String, String> e) {
		return env(e, "CASH_VOUCHER_API_URL") != null && env(e, "CASH_VOUCHER_API_KEY") != null && env(e, "CASH_VOUCHER_WEBHOOK_SECRET") != null;
	}

	public static boolean bnplConfigured(Function<String, String> e) {
		return env(e, "BNPL_API_URL") != null && env(e, "BNPL_API_KEY") != null && env(e, "BNPL_WEBHOOK_SECRET") != null;
	}

	public static boolean cashConfigured() {
		return cashConfigured(System::getenv);
	}

	public static boolean bnplConfigured() {
		return bnplConfigured(System::getenv);
	}

	/** BNPL only makes sense for bigger baskets (festivals, galas); providers decline tiny orders anyway. */
	public static boolean bnplAllowed(BigDecimal total) {
		return total != null && total.compareTo(BNPL_MIN) >= 0;
	}

	/** Webhook signature: hex HMAC-SHA512 of the raw body with the provider's webhook secret. */
	public static void verify(String secret, String raw, String signature) {
		if (secret == null || secret.isBlank()) throw ApiException.unauthorized("Webhook secret is not configured");
		if (signature == null || signature.isBlank()) throw ApiException.unauthorized("Missing signature");
		String expected = Util.hmacSha512(secret, raw == null ? "" : raw);
		if (!Util.timingSafeEq(expected.toLowerCase(), signature.trim().toLowerCase())) throw ApiException.unauthorized("Invalid signature");
	}

	public static CashVoucherProvider cash(boolean demo) {
		return cashConfigured() ? new HttpCash() : demo ? new MockCash() : null;
	}

	public static BnplProvider bnpl(boolean demo) {
		return bnplConfigured() ? new HttpBnpl() : demo ? new MockBnpl() : null;
	}

	public static final class MockCash implements CashVoucherProvider {
		@Override
		public String name() {
			return "mock_cash";
		}

		@Override
		public CashVoucher create(UUID orderId, BigDecimal amount, String buyerPhone) {
			String ref = "CASH" + orderId.toString().replace("-", "").substring(0, 10).toUpperCase();
			return new CashVoucher(ref, "99" + Math.abs(orderId.getMostSignificantBits() % 1_000_000_000_000L),
					OffsetDateTime.now().plusHours(CASH_EXPIRY_HOURS), "Test mode: no shop will accept this. Pay R" + amount + " at any till showing the Pay@ logo.");
		}
	}

	public static final class MockBnpl implements BnplProvider {
		@Override
		public String name() {
			return "mock_bnpl";
		}

		@Override
		public BnplCheckout start(UUID orderId, BigDecimal amount, String returnUrl, String cancelUrl) {
			return new BnplCheckout("BNPL" + orderId.toString().replace("-", "").substring(0, 10).toUpperCase(), returnUrl + "?bnpl=mock", 4);
		}
	}

	private static final ObjectMapper JSON = new ObjectMapper();
	private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

	static JsonNode post(String url, String key, Map<String, Object> body) {
		try {
			HttpRequest req = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(20)).header("Authorization", "Bearer " + key)
					.header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body))).build();
			HttpResponse<String> res = HTTP.send(req, HttpResponse.BodyHandlers.ofString());
			if (res.statusCode() >= 300) throw ApiException.bad("Payment provider did not start checkout");
			return JSON.readTree(res.body());
		} catch (java.io.IOException | InterruptedException e) {
			throw ApiException.bad("Payment provider is unreachable");
		}
	}

	static final class HttpCash implements CashVoucherProvider {
		@Override
		public String name() {
			return System.getenv().getOrDefault("CASH_VOUCHER_PROVIDER", "cash_voucher");
		}

		@Override
		public CashVoucher create(UUID orderId, BigDecimal amount, String buyerPhone) {
			JsonNode n = post(System.getenv("CASH_VOUCHER_API_URL"), System.getenv("CASH_VOUCHER_API_KEY"), Map.of("merchantReference", orderId.toString(),
					"amount", amount.toPlainString(), "currency", "ZAR", "expiresInHours", CASH_EXPIRY_HOURS));
			return new CashVoucher(n.path("reference").asText(), n.path("barcode").asText(), OffsetDateTime.now().plusHours(CASH_EXPIRY_HOURS),
					n.path("instructions").asText("Pay at any till showing the provider's logo."));
		}
	}

	static final class HttpBnpl implements BnplProvider {
		@Override
		public String name() {
			return System.getenv().getOrDefault("BNPL_PROVIDER", "bnpl");
		}

		@Override
		public BnplCheckout start(UUID orderId, BigDecimal amount, String returnUrl, String cancelUrl) {
			JsonNode n = post(System.getenv("BNPL_API_URL"), System.getenv("BNPL_API_KEY"), Map.of("merchantReference", orderId.toString(),
					"amount", amount.toPlainString(), "currency", "ZAR", "redirectConfirmUrl", returnUrl, "redirectCancelUrl", cancelUrl));
			return new BnplCheckout(n.path("orderId").asText(n.path("reference").asText()), n.path("redirectUrl").asText(), n.path("instalments").asInt(4));
		}
	}
}

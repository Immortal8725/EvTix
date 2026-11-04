package za.vula.api.payments;

import java.math.BigDecimal;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Direct SnapScan merchant integration, following https://developer.getsnapscan.com. Off unless SNAPSCAN_SNAPCODE,
 * SNAPSCAN_API_KEY and SNAPSCAN_WEBHOOK_KEY are all set; until then "snapscan" keeps going through Peach.
 *
 * <p>The buyer pays on a strict QR/payment URL ({@code /qr/{snapCode}?id=&amount=&strict=true}). The webhook is checked
 * against the {@code Authorization: SnapScan signature=<hmac>} header (HMAC-SHA256 of the raw body), and then, because
 * SnapScan says to treat webhooks as unauthenticated, the payment is re-read from the authenticated payments API before
 * the order settles.
 */
public final class SnapScanPay {
	public static final String QR_BASE = "https://pos.snapscan.io/qr/";
	public static final String API_BASE = "https://pos.snapscan.io/merchant/api/v1";

	private SnapScanPay() {}

	public record Config(String snapCode, String apiKey, String webhookKey) {
		public boolean live() {
			return notBlank(snapCode) && notBlank(apiKey) && notBlank(webhookKey);
		}
	}

	public static Config fromEnv() {
		return new Config(System.getenv("SNAPSCAN_SNAPCODE"), System.getenv("SNAPSCAN_API_KEY"), System.getenv("SNAPSCAN_WEBHOOK_KEY"));
	}

	public static boolean configured() {
		return fromEnv().live();
	}

	private static boolean notBlank(String s) {
		return s != null && !s.isBlank();
	}

	private static String enc(String s) {
		return URLEncoder.encode(s, StandardCharsets.UTF_8);
	}

	public static long cents(BigDecimal rand) {
		return rand.setScale(2, java.math.RoundingMode.HALF_UP).movePointRight(2).longValueExact();
	}

	/** Strict link: the buyer can't pay less, and the reference can only be paid once. */
	public static String paymentUrl(Config c, String reference, BigDecimal total, String successUrl, String failUrl) {
		return QR_BASE + enc(c.snapCode()) + "?id=" + enc(reference) + "&amount=" + cents(total) + "&strict=true"
				+ (successUrl == null ? "" : "&s_url=" + enc(successUrl)) + (failUrl == null ? "" : "&f_url=" + enc(failUrl));
	}

	public static String hmac(String key, String raw) {
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
			return HexFormat.of().formatHex(mac.doFinal(raw.getBytes(StandardCharsets.UTF_8)));
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	public static boolean validSignature(Config c, String raw, String authorization) {
		if (!notBlank(c.webhookKey()) || raw == null || authorization == null) return false;
		String want = "SnapScan signature=" + hmac(c.webhookKey(), raw);
		return MessageDigest.isEqual(want.getBytes(StandardCharsets.UTF_8), authorization.trim().getBytes(StandardCharsets.UTF_8));
	}

	/** The JSON under the form field {@code payload}. */
	public static String payload(String raw) {
		if (raw == null) return null;
		for (String pair : raw.split("&")) {
			int i = pair.indexOf('=');
			if (i > 0 && "payload".equals(URLDecoder.decode(pair.substring(0, i), StandardCharsets.UTF_8))) {
				return URLDecoder.decode(pair.substring(i + 1), StandardCharsets.UTF_8);
			}
		}
		return null;
	}

	public static String paymentsQuery(String merchantReference) {
		return API_BASE + "/payments?merchantReference=" + enc(merchantReference) + "&status=completed";
	}

	public static String basicAuth(Config c) {
		return "Basic " + java.util.Base64.getEncoder().encodeToString((c.apiKey() + ":").getBytes(StandardCharsets.UTF_8));
	}

	/** A confirmed payment: completed, a payment (not a refund), for our reference, paying at least what we asked. */
	public static boolean settles(com.fasterxml.jackson.databind.JsonNode p, String reference, BigDecimal expected) {
		return p != null && "completed".equals(p.path("status").asText()) && reference.equals(p.path("merchantReference").asText())
				&& !"refund".equals(p.path("transactionType").asText())
				&& p.path("totalAmount").asLong(-1) - p.path("tipAmount").asLong(0) >= cents(expected);
	}
}

package za.vula.api.payments;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Ozow instant EFT (pay from any SA bank app, no card). Off unless OZOW_SITE_CODE, OZOW_PRIVATE_KEY and OZOW_API_KEY
 * are set. When on, "Instant EFT" goes through Ozow instead of Peach EFTsecure.
 *
 * <p>Request hash: SHA-512 of the lower-cased concatenation of the posted fields, in Ozow's order, plus the private key.
 * The notify (webhook) hash is checked the same way before an order is marked paid.
 */
public final class OzowPay {
	public static final String PAY_URL = "https://pay.ozow.com/";

	private OzowPay() {}

	public record Config(String siteCode, String privateKey, String apiKey, boolean test) {
		public boolean live() {
			return notBlank(siteCode) && notBlank(privateKey) && notBlank(apiKey);
		}
	}

	public static Config fromEnv() {
		return new Config(System.getenv("OZOW_SITE_CODE"), System.getenv("OZOW_PRIVATE_KEY"), System.getenv("OZOW_API_KEY"),
				!"false".equalsIgnoreCase(System.getenv("OZOW_IS_TEST")));
	}

	public static boolean configured() {
		return fromEnv().live();
	}

	static boolean notBlank(String s) {
		return s != null && !s.isBlank();
	}

	public static String sha512Lower(String s) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-512").digest(s.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8)));
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	public static String amount(BigDecimal v) {
		return v.setScale(2, RoundingMode.HALF_UP).toPlainString();
	}

	/** The fields Ozow expects, in hash order, with HashCheck added. */
	public static Map<String, String> request(Config c, String transactionRef, String bankRef, BigDecimal total, String cancelUrl,
			String errorUrl, String successUrl, String notifyUrl) {
		Map<String, String> f = new LinkedHashMap<>();
		f.put("SiteCode", c.siteCode());
		f.put("CountryCode", "ZA");
		f.put("CurrencyCode", "ZAR");
		f.put("Amount", amount(total));
		f.put("TransactionReference", transactionRef);
		f.put("BankReference", bankRef.length() > 20 ? bankRef.substring(0, 20) : bankRef);
		f.put("CancelUrl", cancelUrl);
		f.put("ErrorUrl", errorUrl);
		f.put("SuccessUrl", successUrl);
		f.put("NotifyUrl", notifyUrl);
		f.put("IsTest", c.test() ? "true" : "false");
		StringBuilder b = new StringBuilder();
		for (String v : f.values()) b.append(v);
		f.put("HashCheck", sha512Lower(b + c.privateKey()));
		return f;
	}

	public static String checkoutUrl(Map<String, String> fields) {
		StringBuilder b = new StringBuilder(PAY_URL).append('?');
		fields.forEach((k, v) -> b.append(k).append('=').append(URLEncoder.encode(v, StandardCharsets.UTF_8)).append('&'));
		return b.substring(0, b.length() - 1);
	}

	static final String[] NOTIFY_ORDER = { "SiteCode", "TransactionId", "TransactionReference", "Amount", "Status", "Optional1",
			"Optional2", "Optional3", "Optional4", "Optional5", "CurrencyCode", "IsTest", "StatusMessage" };

	/** True when the notify hash matches; Ozow sends it as "Hash". */
	public static boolean verifyNotify(Config c, Map<String, String> n) {
		if (!c.live() || n == null) return false;
		StringBuilder b = new StringBuilder();
		for (String k : NOTIFY_ORDER) b.append(n.getOrDefault(k, ""));
		String want = sha512Lower(b + c.privateKey());
		String got = n.getOrDefault("Hash", n.getOrDefault("HashCheck", ""));
		return MessageDigest.isEqual(want.getBytes(StandardCharsets.UTF_8), got.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8))
				&& c.siteCode().equalsIgnoreCase(n.getOrDefault("SiteCode", ""));
	}

	public static boolean paid(Map<String, String> n) {
		return "Complete".equalsIgnoreCase(n.getOrDefault("Status", ""));
	}
}

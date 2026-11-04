package za.vula.api.payments;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.InetAddress;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

/**
 * PayFast (Network International) hosted checkout, ITN checks and refunds.
 * Off unless PAYFAST_MERCHANT_ID and PAYFAST_MERCHANT_KEY are set. PAYFAST_PASSPHRASE is the "salt passphrase"
 * from the PayFast dashboard; set it, because refunds and every signature use it. PAYFAST_SANDBOX defaults to true,
 * so nothing goes live until it is set to false.
 *
 * <p>Follows https://developers.payfast.co.za/docs: checkout signature is an MD5 of the non-blank fields in the
 * documented order, URL-encoded (upper-case hex, spaces as '+'), with the passphrase appended. An ITN is accepted only
 * when the signature matches, the sender IP is in PayFast's published ranges, the amount matches, the merchant id is
 * ours and PayFast's /eng/query/validate answers VALID.
 */
public final class PayFastPay {
	public static final String LIVE_HOST = "www.payfast.co.za";
	public static final String SANDBOX_HOST = "sandbox.payfast.co.za";
	public static final String API_URL = "https://api.payfast.co.za";

	/** PayFast's published server ranges (developers.payfast.co.za, "Ports and IP addresses"). */
	static final List<String> SOURCE_RANGES = List.of("197.97.145.144/28", "41.74.179.192/27", "102.216.36.0/28",
			"102.216.36.128/28", "144.126.193.139/32");

	private PayFastPay() {}

	public record Config(String merchantId, String merchantKey, String passphrase, boolean sandbox) {
		public boolean live() {
			return notBlank(merchantId) && notBlank(merchantKey);
		}

		public String host() {
			return sandbox ? SANDBOX_HOST : LIVE_HOST;
		}
	}

	public static Config fromEnv() {
		return new Config(System.getenv("PAYFAST_MERCHANT_ID"), System.getenv("PAYFAST_MERCHANT_KEY"),
				System.getenv("PAYFAST_PASSPHRASE"), !"false".equalsIgnoreCase(System.getenv("PAYFAST_SANDBOX")));
	}

	public static boolean configured() {
		return fromEnv().live();
	}

	static boolean notBlank(String s) {
		return s != null && !s.isBlank();
	}

	/** PHP urlencode(): upper-case hex, spaces as '+', and '*' encoded too (Java leaves it). */
	public static String encode(String v) {
		return URLEncoder.encode(v == null ? "" : v.trim(), StandardCharsets.UTF_8).replace("*", "%2A");
	}

	public static String md5(String s) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("MD5").digest(s.getBytes(StandardCharsets.UTF_8)));
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	public static String amount(BigDecimal v) {
		return v.setScale(2, RoundingMode.HALF_UP).toPlainString();
	}

	/** Field string in the given order, skipping blanks, then the passphrase. */
	public static String signature(Map<String, String> ordered, String passphrase) {
		StringBuilder b = new StringBuilder();
		ordered.forEach((k, v) -> {
			if (v != null && !v.isBlank() && !"signature".equals(k)) {
				b.append(k).append('=').append(encode(v)).append('&');
			}
		});
		String s = b.length() == 0 ? "" : b.substring(0, b.length() - 1);
		if (notBlank(passphrase)) {
			s += "&passphrase=" + encode(passphrase);
		}
		return md5(s);
	}

	/** Checkout fields in PayFast's documented order, signed. */
	public static Map<String, String> checkout(Config c, String paymentId, BigDecimal total, String itemName, String returnUrl,
			String cancelUrl, String notifyUrl, String email, String method) {
		Map<String, String> f = new LinkedHashMap<>();
		f.put("merchant_id", c.merchantId());
		f.put("merchant_key", c.merchantKey());
		f.put("return_url", returnUrl);
		f.put("cancel_url", cancelUrl);
		f.put("notify_url", notifyUrl);
		f.put("email_address", email == null ? "" : email);
		f.put("m_payment_id", paymentId);
		f.put("amount", amount(total));
		f.put("item_name", itemName.length() > 100 ? itemName.substring(0, 100) : itemName);
		f.put("payment_method", method == null ? "" : method);
		f.values().removeIf(v -> v == null || v.isBlank());
		f.put("signature", signature(f, c.passphrase()));
		return f;
	}

	public static String checkoutUrl(Config c, Map<String, String> fields) {
		StringBuilder b = new StringBuilder("https://").append(c.host()).append("/eng/process?");
		fields.forEach((k, v) -> b.append(k).append('=').append(encode(v)).append('&'));
		return b.substring(0, b.length() - 1);
	}

	/** Decodes an application/x-www-form-urlencoded ITN body, keeping PayFast's field order. */
	public static Map<String, String> parseForm(String raw) {
		Map<String, String> out = new LinkedHashMap<>();
		if (raw == null || raw.isBlank()) return out;
		for (String pair : raw.split("&")) {
			if (pair.isEmpty()) continue;
			int i = pair.indexOf('=');
			String k = URLDecoder.decode(i < 0 ? pair : pair.substring(0, i), StandardCharsets.UTF_8);
			String v = i < 0 ? "" : URLDecoder.decode(pair.substring(i + 1), StandardCharsets.UTF_8);
			out.put(k, v);
		}
		return out;
	}

	/** The ITN parameter string: every field before "signature", in order, blanks included (as PayFast's own sample). */
	public static String itnParamString(Map<String, String> itn) {
		StringBuilder b = new StringBuilder();
		for (Map.Entry<String, String> e : itn.entrySet()) {
			if ("signature".equals(e.getKey())) break;
			b.append(e.getKey()).append('=').append(encode(e.getValue())).append('&');
		}
		return b.length() == 0 ? "" : b.substring(0, b.length() - 1);
	}

	public static boolean validSignature(Config c, Map<String, String> itn) {
		String got = itn.getOrDefault("signature", "");
		String base = itnParamString(itn);
		if (notBlank(c.passphrase())) base += "&passphrase=" + encode(c.passphrase());
		String want = md5(base);
		return !got.isBlank() && MessageDigest.isEqual(want.getBytes(StandardCharsets.UTF_8),
				got.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8));
	}

	public static boolean validMerchant(Config c, Map<String, String> itn) {
		return c.merchantId() != null && c.merchantId().equals(itn.get("merchant_id"));
	}

	/** Within one cent of what we asked for, as PayFast recommends. */
	public static boolean validAmount(BigDecimal expected, Map<String, String> itn) {
		try {
			return expected.subtract(new BigDecimal(itn.getOrDefault("amount_gross", ""))).abs().compareTo(new BigDecimal("0.01")) <= 0;
		} catch (RuntimeException e) {
			return false;
		}
	}

	/** True when the ITN came from PayFast's ranges. The sandbox posts from the same ranges. */
	public static boolean validSource(String ip) {
		if (ip == null || ip.isBlank()) return false;
		try {
			byte[] addr = InetAddress.getByName(ip.trim()).getAddress();
			if (addr.length != 4) return false;
			for (String cidr : SOURCE_RANGES) {
				if (inRange(addr, cidr)) return true;
			}
		} catch (Exception e) {
			return false;
		}
		return false;
	}

	static boolean inRange(byte[] addr, String cidr) throws Exception {
		String[] parts = cidr.split("/");
		byte[] net = InetAddress.getByName(parts[0]).getAddress();
		int bits = Integer.parseInt(parts[1]);
		int a = toInt(addr);
		int n = toInt(net);
		int mask = bits == 0 ? 0 : -1 << (32 - bits);
		return (a & mask) == (n & mask);
	}

	private static int toInt(byte[] b) {
		return ((b[0] & 0xff) << 24) | ((b[1] & 0xff) << 16) | ((b[2] & 0xff) << 8) | (b[3] & 0xff);
	}

	public static boolean complete(Map<String, String> itn) {
		return "COMPLETE".equalsIgnoreCase(itn.getOrDefault("payment_status", ""));
	}

	public static String validateUrl(Config c) {
		return "https://" + c.host() + "/eng/query/validate";
	}

	/**
	 * Refunds API signature: every header and body variable plus the passphrase, sorted by name, URL-encoded, MD5.
	 */
	public static String apiSignature(Map<String, String> vars, String passphrase) {
		TreeMap<String, String> sorted = new TreeMap<>(vars);
		if (notBlank(passphrase)) sorted.put("passphrase", passphrase);
		StringBuilder b = new StringBuilder();
		sorted.forEach((k, v) -> {
			if (v != null && !v.isBlank()) b.append(k).append('=').append(encode(v)).append('&');
		});
		return md5(b.length() == 0 ? "" : b.substring(0, b.length() - 1));
	}

	public static String refundUrl(Config c, String pfPaymentId) {
		return API_URL + "/refunds/" + encode(pfPaymentId) + (c.sandbox() ? "?testing=true" : "");
	}

	public static long cents(BigDecimal rand) {
		return rand.setScale(2, RoundingMode.HALF_UP).movePointRight(2).longValueExact();
	}
}

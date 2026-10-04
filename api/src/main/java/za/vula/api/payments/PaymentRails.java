package za.vula.api.payments;

import java.util.List;
import java.util.Locale;

/** Country checkout rails. A buyer only sees the methods for the event's country. */
public final class PaymentRails {
	public static final List<String> SOUTH_AFRICA = List.of("card", "capitec", "eft", "snapscan", "voucher");
	public static final List<String> NIGERIA = List.of("paystack");
	public static final List<String> KENYA = List.of("mpesa");

	private PaymentRails() {}

	public static List<String> forCountry(String country) {
		return switch (code(country)) {
			case "NG" -> NIGERIA;
			case "KE" -> KENYA;
			default -> SOUTH_AFRICA;
		};
	}

	public static boolean allows(String method, String country) {
		if (method == null || method.isBlank()) {
			return false;
		}
		return forCountry(country).contains(method.toLowerCase(Locale.ROOT));
	}

	public static String currency(String country) {
		return switch (code(country)) {
			case "NG" -> "NGN";
			case "KE" -> "KES";
			default -> "ZAR";
		};
	}

	/** Peach brand hint sent with the checkout. It does not settle the order. */
	public static String peachBrand(String method) {
		if (method == null) {
			return "CARD";
		}
		return switch (method.toLowerCase(Locale.ROOT)) {
			case "capitec" -> "CAPITECPAY";
			case "eft" -> "EFTSECURE";
			case "snapscan" -> "SNAPSCAN";
			case "voucher" -> "ONEVOUCHER";
			default -> "CARD";
		};
	}

	private static String code(String country) {
		if (country == null || country.isBlank()) {
			return "ZA";
		}
		String c = country.trim().toUpperCase(Locale.ROOT);
		if ("NGN".equals(c) || "NIGERIA".equals(c)) {
			return "NG";
		}
		if ("KES".equals(c) || "KENYA".equals(c)) {
			return "KE";
		}
		if ("ZAR".equals(c) || "SOUTH AFRICA".equals(c)) {
			return "ZA";
		}
		return c.length() > 2 ? c.substring(0, 2) : c;
	}
}

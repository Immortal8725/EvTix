package za.vula.api.payments;

import java.util.List;
import java.util.Locale;

/** Country checkout rails. A buyer only sees the methods for the event's country. */
public final class PaymentRails {
	/** Bank-first: no card fees for the buyer's bank, no chargebacks, and most South Africans bank on their phone. */
	public static final List<String> SOUTH_AFRICA = List.of("capitec", "eft", "card", "snapscan", "voucher");
	/** PayShap (instant bank-to-bank by cellphone ShapID). Offered unless PAYSHAP_ENABLED=false. */
	public static final List<String> SOUTH_AFRICA_WITH_PAYSHAP = List.of("capitec", "payshap", "eft", "card", "snapscan", "voucher");

	public static boolean payShapEnabled() {
		// On by default for South Africa; set PAYSHAP_ENABLED=false to switch it off if the Peach account lacks PayShap.
		return !"false".equalsIgnoreCase(System.getenv("PAYSHAP_ENABLED"));
	}

	/** What the checkout shows for each method, bank options first; {@code recommended} marks the default choice. */
	public static List<java.util.Map<String, Object>> describe(String country) {
		java.util.List<java.util.Map<String, Object>> out = new java.util.ArrayList<>();
		List<String> methods = forCountry(country);
		for (String m : methods) {
			out.add(java.util.Map.of("id", m, "label", label(m), "note", note(m), "kind", isBank(m) ? "bank" : "other",
					"recommended", m.equals(methods.get(0))));
		}
		return out;
	}

	public static boolean isBank(String m) {
		return "capitec".equals(m) || "payshap".equals(m) || "eft".equals(m);
	}

	static String label(String m) {
		return switch (m) {
			case "capitec" -> "Capitec Pay";
			case "payshap" -> "PayShap";
			case "eft" -> OzowPay.configured() ? "Instant EFT (Ozow)" : "Instant EFT";
			case "card" -> "Card";
			case "snapscan" -> "SnapScan";
			case "voucher" -> "1Voucher (cash)";
			case "paystack" -> "Paystack";
			case "mpesa" -> "M-Pesa";
			case "applepay" -> "Apple Pay";
			case "googlepay" -> "Google Pay";
			case "cash" -> "Cash at a shop";
			case "bnpl" -> "Pay later in 4";
			case "payfast" -> "PayFast";
			default -> m;
		};
	}

	static String note(String m) {
		return switch (m) {
			case "capitec" -> "Approve in your Capitec app. No card needed.";
			case "payshap" -> "Instant from any big SA bank app with your cellphone number.";
			case "eft" -> "Pay from your bank app. Any SA bank.";
			case "card" -> "Visa or Mastercard";
			case "snapscan" -> "Scan with SnapScan";
			case "voucher" -> "Buy a voucher with cash at a till, then pay";
			case "cash" -> "Get a reference, pay cash at Shoprite, Pick n Pay or PEP within 48 hours";
			case "payfast" -> "Card, Instant EFT, SnapScan and more on PayFast";
			case "bnpl" -> "Split it into 4 interest-free payments (R300 and up)";
			default -> "";
		};
	}
	public static final List<String> NIGERIA = List.of("paystack");
	public static final List<String> KENYA = List.of("mpesa");

	private PaymentRails() {}

	public static List<String> forCountry(String country) {
		return switch (code(country)) {
			case "NG" -> NIGERIA;
			case "KE" -> KENYA;
			default -> withAlt(payShapEnabled() ? SOUTH_AFRICA_WITH_PAYSHAP : SOUTH_AFRICA, AltPay.cashConfigured(), AltPay.bnplConfigured());
		};
	}

	/** Cash-at-shop and buy-now-pay-later join the SA list only when their provider keys are set. */
	static List<String> withAlt(List<String> base, boolean cash, boolean bnpl) {
		boolean payfast = PayFastPay.configured();
		if (!cash && !bnpl && !payfast) return base;
		java.util.List<String> out = new java.util.ArrayList<>(base);
		if (payfast) out.add(out.indexOf("card") + 1, "payfast");
		if (cash) out.add("cash");
		if (bnpl) out.add("bnpl");
		return List.copyOf(out);
	}

	/**
	 * What the checkout may show right now. Peach-routed options (Capitec Pay, PayShap, card, SnapScan, 1Voucher) need Peach
	 * keys (or the demo simulator); EFT also works through Ozow; cash and BNPL need their own keys; BNPL needs R300 or more.
	 */
	public static List<String> visible(List<String> methods, boolean peachReady, boolean ozowReady, boolean cashReady, boolean bnplReady,
			java.math.BigDecimal total) {
		java.util.List<String> out = new java.util.ArrayList<>();
		for (String m : methods) {
			boolean ok = switch (m) {
				case "eft" -> peachReady || ozowReady;
				case "cash" -> cashReady;
				case "payfast" -> PayFastPay.configured();
				case "bnpl" -> bnplReady && AltPay.bnplAllowed(total);
				case "snapscan" -> peachReady || SnapScanPay.configured();
				case "capitec" -> peachReady || CapitecPayDirect.configured();
				case "payshap", "card", "voucher" -> peachReady;
				default -> true;
			};
			if (ok) out.add(m);
		}
		return out;
	}

	public static List<java.util.Map<String, Object>> describe(List<String> methods) {
		java.util.List<java.util.Map<String, Object>> out = new java.util.ArrayList<>();
		for (String m : methods) {
			out.add(java.util.Map.of("id", m, "label", label(m), "note", note(m), "kind", isBank(m) ? "bank" : "other",
					"recommended", m.equals(methods.get(0))));
		}
		return out;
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
			case "payshap" -> System.getenv().getOrDefault("PEACH_PAYSHAP_BRAND", "PAYSHAP");
			case "snapscan" -> "SNAPSCAN";
			case "voucher" -> "ONEVOUCHER";
			case "applepay" -> "APPLEPAY";
			case "googlepay" -> "GOOGLEPAY";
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

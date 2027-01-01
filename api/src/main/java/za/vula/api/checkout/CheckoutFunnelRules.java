package za.vula.api.checkout;

import com.fasterxml.jackson.databind.JsonNode;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/** Pure rules for checkout funnel stages, payment preferences, PayFast guidance and CSV safety. */
public final class CheckoutFunnelRules {
	public static final String STARTED = "STARTED";
	public static final String REDIRECTED = "REDIRECTED_TO_PAYSTACK";
	public static final String PAID = "PAID";
	public static final String DECLINED = "DECLINED";
	public static final String FAILED = "FAILED";
	public static final String ABANDONED = "ABANDONED";

	public static final Duration ABANDON_AFTER = Duration.ofMinutes(45);

	public static final List<String> PREFERENCES = List.of(
			"card", "instant_eft", "capitec_pay", "wallet", "snapscan_zapper", "pay_later", "cash_shop", "other");

	public static final Set<String> PAYFAST_SIGNALS = Set.of("snapscan_zapper", "pay_later", "cash_shop");

	private static final Map<String, String> PREFERENCE_LABELS = new LinkedHashMap<>();
	static {
		PREFERENCE_LABELS.put("card", "Card");
		PREFERENCE_LABELS.put("instant_eft", "Instant EFT");
		PREFERENCE_LABELS.put("capitec_pay", "Capitec Pay");
		PREFERENCE_LABELS.put("wallet", "Apple Pay / Google Pay");
		PREFERENCE_LABELS.put("snapscan_zapper", "SnapScan / Zapper");
		PREFERENCE_LABELS.put("pay_later", "Pay later (instalments)");
		PREFERENCE_LABELS.put("cash_shop", "Cash at a shop");
		PREFERENCE_LABELS.put("other", "Other");
	}

	private static final Pattern CARD_DIGITS = Pattern.compile("(?:\\d[\\s-]?){13,19}");

	private CheckoutFunnelRules() {
	}

	public static String preference(String raw) {
		if (raw == null || raw.isBlank()) {
			throw new IllegalArgumentException("Choose a payment option");
		}
		String key = raw.trim().toLowerCase(Locale.ROOT);
		if (!PREFERENCE_LABELS.containsKey(key)) {
			throw new IllegalArgumentException("Unknown payment option");
		}
		return key;
	}

	public static String preferenceLabel(String key) {
		return PREFERENCE_LABELS.getOrDefault(key, key == null ? "Other" : key);
	}

	public static boolean isTerminal(String stage) {
		return PAID.equals(stage) || DECLINED.equals(stage) || FAILED.equals(stage) || ABANDONED.equals(stage);
	}

	/**
	 * Ordered transitions: PAID always wins; STARTED can move to anything; REDIRECTED can move to any
	 * outcome; DECLINED/FAILED/ABANDONED can still become PAID if a late webhook confirms settlement,
	 * or move from ABANDONED to DECLINED/FAILED if verification reveals an explicit gateway decline.
	 */
	public static boolean canTransition(String current, String next) {
		if (next == null || next.equals(current)) {
			return false;
		}
		if (current == null) {
			return true;
		}
		if (PAID.equals(current)) {
			return false;
		}
		if (PAID.equals(next)) {
			return true;
		}
		return switch (current) {
			case STARTED -> REDIRECTED.equals(next) || DECLINED.equals(next) || FAILED.equals(next) || ABANDONED.equals(next);
			case REDIRECTED -> DECLINED.equals(next) || FAILED.equals(next) || ABANDONED.equals(next);
			case ABANDONED -> DECLINED.equals(next) || FAILED.equals(next);
			default -> false;
		};
	}

	public static String normaliseChannel(String raw) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		String c = raw.trim().toLowerCase(Locale.ROOT);
		return switch (c) {
			case "card" -> "card";
			case "bank", "bank_transfer", "eft", "ozow" -> "bank_transfer";
			case "capitec", "capitec_pay" -> "capitec_pay";
			case "apple_pay", "applepay" -> "apple_pay";
			case "google_pay", "googlepay" -> "google_pay";
			case "payshap" -> "payshap";
			case "snapscan", "qr", "zapper" -> "qr";
			case "ussd" -> "ussd";
			case "mobile_money", "mpesa" -> "mobile_money";
			case "cash", "voucher" -> "cash";
			case "bnpl" -> "pay_later";
			default -> c.length() > 40 ? c.substring(0, 40) : c;
		};
	}

	public static String channelLabel(String channel) {
		if (channel == null || channel.isBlank()) {
			return "Not reported";
		}
		return switch (channel) {
			case "card" -> "Card";
			case "bank_transfer" -> "Bank transfer / EFT";
			case "capitec_pay" -> "Capitec Pay";
			case "apple_pay" -> "Apple Pay";
			case "google_pay" -> "Google Pay";
			case "payshap" -> "PayShap";
			case "qr" -> "QR / SnapScan";
			case "ussd" -> "USSD";
			case "mobile_money" -> "Mobile money";
			case "cash" -> "Cash / voucher";
			case "pay_later" -> "Pay later";
			default -> channel;
		};
	}

	/** Keep gateway decline reasons short and strip any accidental card-number sequences. */
	public static String sanitiseReason(String raw) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		String clean = CARD_DIGITS.matcher(raw.replaceAll("[\r\n\t]+", " ").trim()).replaceAll("[redacted]");
		if (clean.length() > 240) {
			clean = clean.substring(0, 240);
		}
		return clean;
	}

	/** Extract the channel and gateway response from a Paystack webhook or verify response. */
	public static PaystackOutcome parsePaystack(JsonNode data, boolean ok) {
		String channel = normaliseChannel(text(data, "channel"));
		String gateway = text(data, "gateway_response");
		String status = text(data, "status");
		String reason = ok ? null : sanitiseReason(gateway != null ? gateway : status);
		String stage = ok ? PAID : ("abandoned".equalsIgnoreCase(status) ? ABANDONED
				: (gateway != null && !gateway.isBlank() ? DECLINED : FAILED));
		return new PaystackOutcome(stage, channel, reason);
	}

	public record PaystackOutcome(String stage, String channel, String reason) {
	}

	public static double pct(long part, long total) {
		if (total <= 0) {
			return 0.0;
		}
		return BigDecimal.valueOf(part * 100.0 / total).setScale(1, RoundingMode.HALF_UP).doubleValue();
	}

	/** Highlight PayFast when abandonment is over 20% and SnapScan, Pay later or cash are at least 30% of answers. */
	public static boolean considerPayFast(double abandonedPct, Map<String, Long> preferenceCounts) {
		if (abandonedPct <= 20.0 || preferenceCounts == null || preferenceCounts.isEmpty()) {
			return false;
		}
		long total = 0;
		long payFastRelated = 0;
		for (var e : preferenceCounts.entrySet()) {
			long count = e.getValue() == null ? 0 : e.getValue();
			total += count;
			if (PAYFAST_SIGNALS.contains(e.getKey())) {
				payFastRelated += count;
			}
		}
		return total > 0 && (payFastRelated * 100.0 / total) >= 30.0;
	}

	public static double payFastSignalPct(Map<String, Long> preferenceCounts) {
		if (preferenceCounts == null || preferenceCounts.isEmpty()) {
			return 0.0;
		}
		long total = 0;
		long payFastRelated = 0;
		for (var e : preferenceCounts.entrySet()) {
			long count = e.getValue() == null ? 0 : e.getValue();
			total += count;
			if (PAYFAST_SIGNALS.contains(e.getKey())) {
				payFastRelated += count;
			}
		}
		return pct(payFastRelated, total);
	}

	public static String csvCell(Object v) {
		String s = v == null ? "" : String.valueOf(v);
		if (!s.isEmpty() && (s.charAt(0) == '=' || s.charAt(0) == '+' || s.charAt(0) == '-' || s.charAt(0) == '@')) {
			s = "'" + s;
		}
		if (s.contains(",") || s.contains("\"") || s.contains("\n") || s.contains("\r")) {
			return "\"" + s.replace("\"", "\"\"") + "\"";
		}
		return s;
	}

	private static String text(JsonNode n, String field) {
		if (n == null || n.isMissingNode() || !n.hasNonNull(field)) {
			return null;
		}
		String v = n.get(field).asText();
		return v == null || v.isBlank() ? null : v;
	}
}

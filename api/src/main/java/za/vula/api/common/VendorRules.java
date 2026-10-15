package za.vula.api.common;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/** Validation for vendor profiles, briefs and bids. The server is the only judge; clients mirror these for hints. */
public final class VendorRules {
	private VendorRules() {
	}

	public static final Map<String, String> TRADES = new LinkedHashMap<>();
	static {
		TRADES.put("sound", "Sound and PA");
		TRADES.put("lighting", "Lighting");
		TRADES.put("staging", "Staging and rigging");
		TRADES.put("screens", "Screens and AV");
		TRADES.put("security", "Security company");
		TRADES.put("bar", "Bar service");
		TRADES.put("catering", "Catering");
		TRADES.put("decor", "Décor and draping");
		TRADES.put("tents", "Tents and marquees");
		TRADES.put("toilets", "Mobile toilets");
		TRADES.put("power", "Generators and power");
		TRADES.put("transport", "Transport and shuttles");
		TRADES.put("cleaning", "Cleaning and waste");
		TRADES.put("medical", "Medical standby");
		TRADES.put("media", "Photo and video studio");
	}

	public static final List<String> BID_LIVE = List.of("submitted", "awarded");
	private static final BigDecimal MAX = new BigDecimal("10000000");
	private static final Pattern VAT = Pattern.compile("^4\\d{9}$");
	private static final Pattern URL = Pattern.compile("^https://[A-Za-z0-9.-]+\\.[A-Za-z]{2,}(/[^\\s@]*)?$");

	public static String trade(Object raw) {
		String t = raw == null ? "" : raw.toString().trim().toLowerCase(Locale.ROOT);
		if (!TRADES.containsKey(t)) throw ApiException.bad("Pick a trade from the list");
		return t;
	}

	public static String name(Object raw) {
		String s = text(raw, 160);
		if (s == null || s.length() < 2) throw ApiException.bad("Add the business name");
		return s;
	}

	public static String text(Object raw, int max) {
		if (raw == null) return null;
		String s = raw.toString().strip();
		if (s.isEmpty()) return null;
		if (s.length() > max) throw ApiException.bad("Keep it under " + max + " characters");
		return s;
	}

	public static BigDecimal amount(Object raw, String what) {
		BigDecimal v;
		try {
			v = new BigDecimal(raw == null ? "" : raw.toString().replace(" ", "").replace(",", "").replace("R", ""));
		} catch (NumberFormatException e) {
			throw ApiException.bad(what + " must be a number in rand");
		}
		if (v.signum() <= 0 || v.compareTo(MAX) > 0) throw ApiException.bad(what + " must be between R1 and R10 000 000");
		return Util.money(v);
	}

	public static String website(Object raw) {
		String s = text(raw, 300);
		if (s == null) return null;
		if (!URL.matcher(s).matches()) throw ApiException.bad("Website must start with https://");
		return s;
	}

	public static String vat(Object raw) {
		String s = raw == null ? "" : raw.toString().replace(" ", "");
		if (s.isEmpty()) return null;
		if (!VAT.matcher(s).matches()) throw ApiException.bad("A South African VAT number is 10 digits starting with 4");
		return s;
	}

	public static Integer teamSize(Object raw) {
		if (raw == null || raw.toString().isBlank()) return null;
		int n;
		try {
			n = Integer.parseInt(raw.toString().trim());
		} catch (NumberFormatException e) {
			throw ApiException.bad("Team size must be a number");
		}
		if (n < 1 || n > 2000) throw ApiException.bad("Team size must be 1 to 2 000");
		return n;
	}

	/** A bid can change only while it is submitted and the brief is still open. */
	public static void editable(String bidStatus, String jobStatus) {
		if (!"submitted".equals(bidStatus)) throw ApiException.bad("Only a submitted bid can change");
		if (!"open".equals(jobStatus)) throw ApiException.bad("This brief is closed");
	}
}

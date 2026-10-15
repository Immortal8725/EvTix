package za.vula.api.common;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;
import java.util.Set;

/** Validation and privacy rules for crew profiles, portfolios and distance search. */
public final class CrewProfileRules {
	private CrewProfileRules() {
	}

	public static final Set<String> KINDS = Set.of("individual", "company");
	public static final Set<String> PORTFOLIO_KINDS = Set.of("photo", "video", "mix", "link");
	public static final int MAX_PORTFOLIO = 12;

	public static String kind(Object raw) {
		String k = raw == null ? "individual" : raw.toString().trim().toLowerCase(Locale.ROOT);
		if (!KINDS.contains(k)) throw ApiException.bad("Choose individual or company");
		return k;
	}

	/** PSIRA registration numbers are numeric; we accept 6 to 10 digits. Required when offering security. */
	public static String psira(Object raw, boolean offersSecurity) {
		String v = raw == null ? "" : raw.toString().replaceAll("\\s", "");
		if (v.isEmpty()) {
			if (offersSecurity) throw ApiException.bad("Security crew must give their PSIRA registration number");
			return null;
		}
		if (!v.matches("\\d{6,10}")) throw ApiException.bad("PSIRA numbers are 6 to 10 digits");
		return v;
	}

	public static String text(Object raw, int max, String label) {
		if (raw == null || raw.toString().isBlank()) return null;
		String v = raw.toString().trim().replaceAll("\\s+", " ");
		if (v.length() > max) throw ApiException.bad(label + " is too long (max " + max + ")");
		return v;
	}

	public static int travelKm(Object raw) {
		if (raw == null || raw.toString().isBlank()) return 40;
		try {
			int v = Integer.parseInt(raw.toString().trim());
			if (v < 1 || v > 500) throw ApiException.bad("Travel distance must be 1 to 500 km");
			return v;
		} catch (NumberFormatException e) {
			throw ApiException.bad("Travel distance must be a whole number of km");
		}
	}

	/** Base coordinates are rounded to 2 decimals (about 1 km) before storage and never returned. */
	public static BigDecimal coarse(Object raw, double min, double max, String label) {
		if (raw == null || raw.toString().isBlank()) return null;
		try {
			double v = Double.parseDouble(raw.toString());
			if (v < min || v > max) throw ApiException.bad(label + " is out of range");
			return BigDecimal.valueOf(v).setScale(2, RoundingMode.HALF_UP);
		} catch (NumberFormatException e) {
			throw ApiException.bad(label + " is not a number");
		}
	}

	public static String portfolioKind(Object raw) {
		String k = raw == null ? "link" : raw.toString().trim().toLowerCase(Locale.ROOT);
		if (!PORTFOLIO_KINDS.contains(k)) throw ApiException.bad("Portfolio items are photo, video, mix or link");
		return k;
	}

	/** https only, no credentials in the URL, sane length. */
	public static String portfolioUrl(Object raw) {
		String u = raw == null ? "" : raw.toString().trim();
		if (!u.matches("(?i)https://[^\\s@]{4,500}")) throw ApiException.bad("Use a full https:// link");
		return u;
	}

	/** Great-circle distance in km. */
	public static double km(double lat1, double lng1, double lat2, double lng2) {
		double r = 6371.0;
		double dLat = Math.toRadians(lat2 - lat1);
		double dLng = Math.toRadians(lng2 - lng1);
		double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
				+ Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
		return 2 * r * Math.asin(Math.sqrt(a));
	}

	/** Shown distance: whole km, never below 1, so it can't pinpoint a home. */
	public static int shownKm(double km) {
		return Math.max(1, (int) Math.round(km));
	}
}

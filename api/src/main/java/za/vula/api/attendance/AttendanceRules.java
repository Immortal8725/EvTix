package za.vula.api.attendance;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import za.vula.api.common.GeoRadius;
import za.vula.api.common.QrKeys;
import za.vula.api.common.Util;

/** Pure rules for campus registers: rotating venue codes, NFC tag tokens, location flags, card hashing. */
public final class AttendanceRules {
	public static final String VENUE_PREFIX = "AZV1.";
	/** A new venue code every 15 seconds. */
	public static final int VENUE_STEP_SECONDS = 15;
	/** One step either side (about 15s) for slow cameras and clock drift. */
	public static final int VENUE_SKEW_STEPS = 1;
	public static final int MIN_RADIUS_M = 50;
	public static final int MAX_RADIUS_M = 5000;
	public static final int COORD_RETENTION_DAYS = 30;
	public static final List<String> METHODS = List.of("ticket", "venue_qr", "nfc_tag", "card", "manual");

	/** SA public universities and a selection of TVET colleges. "Other" lets smaller colleges in. */
	public static final List<String> INSTITUTIONS = List.of(
			"CPUT", "CUT", "DUT", "MUT", "NMU", "NWU", "Rhodes", "SMU", "Sol Plaatje", "Stellenbosch", "TUT",
			"UCT", "UFH", "UFS", "UJ", "UKZN", "UL", "UMP", "UNISA", "UNIVEN", "UNIZULU", "UP", "UWC", "VUT", "Wits",
			"WSU",
			"Boland TVET", "Buffalo City TVET", "Capricorn TVET", "Central JHB TVET", "Coastal KZN TVET",
			"College of Cape Town TVET", "Ekurhuleni East TVET", "Ekurhuleni West TVET", "Elangeni TVET",
			"False Bay TVET", "Gert Sibande TVET", "Motheo TVET", "Northlink TVET", "Orbit TVET",
			"South West Gauteng TVET", "Tshwane North TVET", "Tshwane South TVET", "Umfolozi TVET",
			"Vhembe TVET", "Vuselela TVET", "Waterberg TVET", "West Coast TVET", "Other");

	private AttendanceRules() {}

	/** Remote methods: they put a student on the register but never admit (use) the ticket. */
	public static final List<String> SELF_METHODS = List.of("venue_qr", "nfc_tag");

	/** Explicit organiser setting wins; otherwise free events allow self check-in and paid events don't. */
	public static boolean selfCheckInAllowed(Boolean setting, boolean paidEvent) {
		return setting != null ? setting : !paidEvent;
	}

	/** Any ticket type with a price above zero makes the event paid. */
	public static boolean paid(java.util.Collection<java.math.BigDecimal> prices) {
		return prices.stream().anyMatch(p -> p != null && p.signum() > 0);
	}

	/**
	 * Series gate scan: a duplicate only when this session already has a GATE mark. A student who
	 * self-checked in still gets admitted at the door (their ticket was never used by it).
	 */
	public static boolean gateDuplicate(boolean marked, String existingMethod) {
		return !marked && !SELF_METHODS.contains(existingMethod);
	}

	public static long venueStep(Instant now) {
		return now.getEpochSecond() / VENUE_STEP_SECONDS;
	}

	public static String venueSig(String eventKey, UUID eventId, long step) {
		return Util.hmacSha256(eventKey, "venue|" + eventId + "|" + step).substring(0, QrKeys.SIG_HEX);
	}

	public static String venueCode(String eventKey, UUID eventId, long step) {
		return VENUE_PREFIX + eventId + "." + step + "." + venueSig(eventKey, eventId, step);
	}

	public record Parsed(UUID eventId, long step, String sig) {}

	public static Parsed parseVenue(String code) {
		if (code == null || !code.startsWith(VENUE_PREFIX)) return null;
		String[] parts = code.substring(VENUE_PREFIX.length()).split("\\.");
		if (parts.length != 3) return null;
		try {
			return new Parsed(UUID.fromString(parts[0]), Long.parseLong(parts[1]), parts[2].toLowerCase(Locale.ROOT));
		} catch (Exception e) {
			return null;
		}
	}

	/** Valid only for the event's own key and within the skew window, so a forwarded photo dies in ~30s. */
	public static boolean venueValid(String eventKey, UUID realEventId, Parsed p, Instant now) {
		if (p == null || !p.eventId().equals(realEventId)) return false;
		if (Math.abs(p.step() - venueStep(now)) > VENUE_SKEW_STEPS) return false;
		return Util.timingSafeEq(venueSig(eventKey, realEventId, p.step()), p.sig());
	}

	/** Static token for an NFC sticker. Stickers cannot rotate, so NFC check-ins lean on the location flag. */
	public static String nfcToken(String eventKey, UUID eventId) {
		return Util.hmacSha256(eventKey, "nfc|" + eventId).substring(0, QrKeys.SIG_HEX);
	}

	public static boolean nfcValid(String eventKey, UUID eventId, String token) {
		return token != null && Util.timingSafeEq(nfcToken(eventKey, eventId), token.toLowerCase(Locale.ROOT));
	}

	public static int clampRadius(int m) {
		return Math.max(MIN_RADIUS_M, Math.min(MAX_RADIUS_M, m));
	}

	public record Flag(Integer distanceM, boolean flagged, String reason) {}

	/**
	 * Location never blocks a check-in. It only flags: far from the venue, or a very vague fix.
	 * No venue pin or no location shared: nothing to compare, no flag.
	 */
	public static Flag locationFlag(Double venueLat, Double venueLng, int radiusM, Double lat, Double lng, Double accuracyM) {
		if (venueLat == null || venueLng == null || lat == null || lng == null || !GeoRadius.validPoint(lat, lng)) {
			return new Flag(null, false, null);
		}
		int d = (int) Math.round(GeoRadius.km(venueLat, venueLng, lat, lng) * 1000);
		double slack = accuracyM == null ? 0 : Math.min(Math.max(accuracyM, 0), 200);
		if (d > radiusM + slack) {
			return new Flag(d, true, "About " + (d >= 1000 ? (d / 100) / 10.0 + " km" : d + " m") + " from the venue");
		}
		if (accuracyM != null && accuracyM > 1000) {
			return new Flag(d, true, "Location too vague to confirm");
		}
		return new Flag(d, false, null);
	}

	public static String normaliseCard(String raw) {
		if (raw == null) return "";
		return raw.replaceAll("[\\s:-]", "").toUpperCase(Locale.ROOT);
	}

	/** Only a hash of the card number/UID is stored. */
	public static String cardHash(String raw) {
		String n = normaliseCard(raw);
		if (n.length() < 4 || n.length() > 64) throw new IllegalArgumentException("Card not readable");
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(("card:" + n).getBytes(StandardCharsets.UTF_8)));
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	public static String normaliseStudentNumber(String raw) {
		if (raw == null) return null;
		String s = raw.replaceAll("\\s", "").toUpperCase(Locale.ROOT);
		return s.matches("[A-Z0-9]{4,20}") ? s : null;
	}

	public static String csv(Object v) {
		String s = v == null ? "" : v.toString();
		// Defuse spreadsheet formulas (CSV injection).
		if (!s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0) s = "'" + s;
		if (s.contains(",") || s.contains("\"") || s.contains("\n") || s.contains("\r")) {
			s = "\"" + s.replace("\"", "\"\"") + "\"";
		}
		return s;
	}
}

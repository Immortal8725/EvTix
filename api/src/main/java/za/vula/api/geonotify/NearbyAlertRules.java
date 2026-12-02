package za.vula.api.geonotify;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import za.vula.api.campus.CityCentroids;

/**
 * Pure rules for nearby alerts: how coarse the stored area is, what counts as moving, how often we may send, and what
 * the digest says. No database here so every rule is unit-tested.
 */
public final class NearbyAlertRules {
	/** Grid cell size in degrees. 0.05 degrees is about 5.5 km north-south in South Africa. */
	public static final double CELL_DEG = 0.05;
	/** Moving at least this far (cell centre to cell centre) counts as a new area, even inside one town. */
	public static final double MOVE_KM = 20;
	public static final int DEFAULT_RADIUS_KM = 30;
	public static final int MIN_RADIUS_KM = 5;
	public static final int MAX_RADIUS_KM = 100;
	public static final int MAX_DIGESTS_PER_DAY = 3;
	public static final int MAX_EVENTS_PER_DIGEST = 5;
	public static final int LOOKAHEAD_DAYS = 30;
	public static final String TEMPLATE = "nearby_digest";
	public static final String SOLD_ELSEWHERE = "Tickets sold elsewhere";
	private static final double EARTH_KM = 6371.0088;
	private static final ZoneId SAST = ZoneId.of("Africa/Johannesburg");
	private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("EEE d MMM, HH:mm", Locale.forLanguageTag("en-ZA"));

	/** Categories a buyer can tick: the browse filters (web CATS, app eventCategories) plus festival and comedy. */
	public static final List<String> CATEGORIES = List.of("music", "nightlife", "religious", "community", "sports", "festival",
			"comedy");

	private NearbyAlertRules() {}

	public record Area(String city, double cellLat, double cellLng) {
		/** Display text for the area: the town, or "a new area" when no town is near. */
		public String label() {
			return city == null || city.isBlank() ? "a new area" : CityCentroids.label(city);
		}
	}

	/** Why an event matched. Lower rank is a stronger reason and wins the one line we show. */
	public enum Reason {
		INTERESTED(0, "you marked it interested"),
		ARTIST(1, "an artist you follow"),
		ORGANISER(2, "an organiser you follow"),
		SOCIETY(3, "your society"),
		VENUE(4, "a venue you follow"),
		ACTIVITY(5, "matches your campus activities"),
		CATEGORY(6, "a category you like"),
		PAST_CATEGORY(7, "like events you've been to");

		public final int rank;
		public final String text;

		Reason(int rank, String text) {
			this.rank = rank;
			this.text = text;
		}
	}

	public static double km(double lat1, double lng1, double lat2, double lng2) {
		double p1 = Math.toRadians(lat1), p2 = Math.toRadians(lat2);
		double dp = p2 - p1, dl = Math.toRadians(lng2 - lng1);
		double a = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
		return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(a)));
	}

	public static boolean validPoint(Double lat, Double lng) {
		return lat != null && lng != null && !lat.isNaN() && !lng.isNaN() && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
	}

	/** Snap to the 0.05 degree grid, so we never hold more than a ~5 km square. */
	public static double snap(double deg) {
		return Math.round(deg / CELL_DEG) * CELL_DEG;
	}

	static double round2(double d) {
		return Math.round(d * 100) / 100.0;
	}

	/** The only place we keep: nearest town (or null) and the cell centre. The exact point is dropped here. */
	public static Area coarse(double lat, double lng) {
		double cLat = round2(snap(lat)), cLng = round2(snap(lng));
		return new Area(CityCentroids.nearest(cLat, cLng), cLat, cLng);
	}

	/** From a saved city name only (web without location, or a typed town). Null when the town is unknown. */
	public static Area fromCity(String city) {
		double[] c = CityCentroids.lookup(city);
		if (c == null) return null;
		return new Area(CityCentroids.key(city), round2(snap(c[0])), round2(snap(c[1])));
	}

	/**
	 * A significant move: a different town, or a cell at least MOVE_KM away. The very first area is a baseline,
	 * not a move, so switching the alerts on never sends a digest for where you already are.
	 */
	public static boolean movedTo(Area previous, Area next) {
		if (next == null) return false;
		if (previous == null) return false;
		boolean bothTowns = previous.city() != null && next.city() != null;
		if (bothTowns && !previous.city().equals(next.city())) return true;
		return km(previous.cellLat(), previous.cellLng(), next.cellLat(), next.cellLng()) >= MOVE_KM;
	}

	public static int radiusKm(Object raw) {
		if (raw == null || String.valueOf(raw).isBlank()) return DEFAULT_RADIUS_KM;
		int r;
		try {
			r = (int) Math.round(Double.parseDouble(String.valueOf(raw)));
		} catch (NumberFormatException e) {
			throw new IllegalArgumentException("Radius must be a number of kilometres");
		}
		return Math.max(MIN_RADIUS_KM, Math.min(MAX_RADIUS_KM, r));
	}

	/** Keep only known categories, lower case, no repeats. Unknown words are dropped, not stored. */
	public static String categories(Object raw) {
		if (raw == null) return "";
		List<String> parts = new ArrayList<>();
		if (raw instanceof Iterable<?> it) {
			for (Object o : it) parts.add(String.valueOf(o));
		} else {
			for (String s : String.valueOf(raw).split(",")) parts.add(s);
		}
		Set<String> kept = new LinkedHashSet<>();
		for (String p : parts) {
			String c = p.trim().toLowerCase(Locale.ROOT);
			if (CATEGORIES.contains(c)) kept.add(c);
		}
		return String.join(",", kept);
	}

	public static boolean categoryTicked(String eventCategory, String ticked) {
		if (eventCategory == null || ticked == null || ticked.isBlank()) return false;
		String c = eventCategory.trim().toLowerCase(Locale.ROOT);
		for (String t : ticked.split(",")) {
			if (!t.isBlank() && c.equals(t.trim())) return true;
		}
		return false;
	}

	/**
	 * One digest per area change and at most MAX_DIGESTS_PER_DAY in 24 hours. A change with no digest yet is one
	 * where the last digest is older than the change.
	 */
	public static boolean allowDigest(OffsetDateTime areaChangedAt, OffsetDateTime lastDigestAt, long digestsLast24h) {
		if (areaChangedAt == null) return false;
		if (digestsLast24h >= MAX_DIGESTS_PER_DAY) return false;
		return lastDigestAt == null || lastDigestAt.isBefore(areaChangedAt);
	}

	/** Gate and door staff accounts are work logins, not fans. Everyone else can be a buyer. */
	public static boolean eligibleRole(String role) {
		if (role == null) return true;
		return switch (role.trim().toLowerCase(Locale.ROOT)) {
			case "staff", "scanner", "supervisor", "box_office" -> false;
			default -> true;
		};
	}

	/** Is the event inside the radius? Pinned point first; otherwise its town centre, never a guessed venue. */
	public static boolean inRadius(Area area, int radiusKm, Double eventLat, Double eventLng, String eventCity) {
		if (eventLat != null && eventLng != null) {
			return km(area.cellLat(), area.cellLng(), eventLat, eventLng) <= radiusKm;
		}
		double[] c = CityCentroids.lookup(eventCity);
		if (c != null) return km(area.cellLat(), area.cellLng(), c[0], c[1]) <= radiusKm;
		return area.city() != null && area.city().equals(CityCentroids.key(eventCity));
	}

	public record Line(String title, OffsetDateTime start, String venue, String slug, boolean external, String sellerLabel,
			Reason reason) {}

	public static String when(OffsetDateTime t) {
		return t == null ? "" : WHEN.format(t.atZoneSameInstant(SAST));
	}

	/** Push and inbox title. */
	public static String title(Area area, int count) {
		return "Near " + area.label() + ": " + count + (count == 1 ? " event" : " events") + " for you";
	}

	/**
	 * The inbox text. One line per event: title, SAST time, venue, how tickets are sold, why it matched, link.
	 * External listings say "Tickets sold elsewhere" so nobody thinks Azantix sells them.
	 */
	public static String body(Area area, List<Line> lines) {
		StringBuilder b = new StringBuilder();
		b.append("You're near ").append(area.label()).append(". Upcoming events that match what you follow:");
		for (Line l : lines) {
			b.append("\n• ").append(l.title() == null ? "Event" : l.title().trim());
			String w = when(l.start());
			if (!w.isEmpty()) b.append(" · ").append(w);
			if (l.venue() != null && !l.venue().isBlank()) b.append(" · ").append(l.venue().trim());
			if (l.external()) {
				b.append(" · ").append(SOLD_ELSEWHERE);
				if (l.sellerLabel() != null && !l.sellerLabel().isBlank()) b.append(" (").append(l.sellerLabel().trim()).append(")");
			}
			if (l.reason() != null) b.append(" · ").append(l.reason().text);
			if (l.slug() != null && !l.slug().isBlank()) b.append(" /events/").append(l.slug().trim());
		}
		b.append("\nTurn these off any time in Messages > Nearby alerts.");
		return b.toString();
	}

	/** Short push text: the first event and how many more. */
	public static String pushText(List<Line> lines) {
		if (lines.isEmpty()) return "";
		Line first = lines.get(0);
		String s = (first.title() == null ? "Event" : first.title().trim()) + (first.external() ? " (" + SOLD_ELSEWHERE + ")" : "");
		return lines.size() == 1 ? s : s + " and " + (lines.size() - 1) + " more";
	}
}

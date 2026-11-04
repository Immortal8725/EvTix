package za.vula.api.transport;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Locale;

/** Pure rules for shuttles, lift sharing and ride links. No I/O, so it is unit-tested directly. */
public final class TransportRules {
	private TransportRules() {}

	public static final int MAX_SEATS_PER_ORDER = 10;
	public static final int REPORTS_TO_HIDE = 3;
	/** Order states that hold a shuttle seat. Expired, failed and refunded orders free it. */
	public static final String SEAT_HOLDING_SQL =
			"(o.status IN ('paid','claimed') OR (o.status IN ('held','payment_pending') AND o.hold_expires_at > now()))";

	public static String pickup(Object v) {
		String s = v == null ? "" : v.toString().trim();
		if (s.isEmpty()) throw new IllegalArgumentException("Give the pickup point");
		return s.length() > 200 ? s.substring(0, 200) : s;
	}

	public static int routeSeats(Object v) {
		int n = toInt(v, "Seats");
		if (n < 1 || n > 500) throw new IllegalArgumentException("Seats must be between 1 and 500");
		return n;
	}

	public static int bookingSeats(Object v) {
		int n = v == null ? 1 : toInt(v, "Seats");
		if (n < 1 || n > MAX_SEATS_PER_ORDER) throw new IllegalArgumentException("Book between 1 and " + MAX_SEATS_PER_ORDER + " shuttle seats");
		return n;
	}

	public static BigDecimal price(Object v) {
		BigDecimal p;
		try {
			p = new BigDecimal(String.valueOf(v)).setScale(2, RoundingMode.HALF_UP);
		} catch (RuntimeException e) {
			throw new IllegalArgumentException("Give the shuttle price in rand");
		}
		if (p.signum() < 0 || p.compareTo(new BigDecimal("5000")) > 0) throw new IllegalArgumentException("Shuttle price must be R0 to R5 000");
		return p;
	}

	/** Departure must be before the event ends; a return trip must be after departure. */
	public static void times(Instant depart, Instant ret, Instant eventEnd) {
		if (depart == null) throw new IllegalArgumentException("Give the departure time");
		if (eventEnd != null && !depart.isBefore(eventEnd)) throw new IllegalArgumentException("The shuttle must leave before the event ends");
		if (ret != null && !ret.isAfter(depart)) throw new IllegalArgumentException("The return trip must be after departure");
	}

	/** Seat check under the route lock: taken excludes this order's own existing booking. */
	public static boolean seatsFree(int capacity, int takenByOthers, int wanted) {
		return takenByOthers + wanted <= capacity;
	}

	public static BigDecimal amount(BigDecimal price, int seats) {
		return price.multiply(BigDecimal.valueOf(seats)).setScale(2, RoundingMode.HALF_UP);
	}

	public static String kind(Object v) {
		String k = v == null ? "" : v.toString().trim().toLowerCase(Locale.ROOT);
		if (!k.equals("driver") && !k.equals("rider")) throw new IllegalArgumentException("Choose whether you offer a lift or need one");
		return k;
	}

	/** Areas match case- and space-insensitively, so "Soweto " and "soweto" pair up. */
	public static String area(Object v) {
		String s = v == null ? "" : v.toString().trim().replaceAll("\\s+", " ");
		if (s.length() < 2) throw new IllegalArgumentException("Give your area or suburb");
		return s.length() > 120 ? s.substring(0, 120) : s;
	}

	public static boolean sameArea(String a, String b) {
		return a != null && b != null && a.trim().replaceAll("\\s+", " ").equalsIgnoreCase(b.trim().replaceAll("\\s+", " "));
	}

	/** Drivers see riders and riders see drivers. */
	public static String opposite(String kind) {
		return "driver".equals(kind) ? "rider" : "driver";
	}

	/** POPIA: until both people accept, a number shows only as 082 *** **67. */
	public static String maskPhone(String phone) {
		if (phone == null) return "";
		String d = phone.replaceAll("\\D", "");
		if (d.startsWith("27") && d.length() == 11) d = "0" + d.substring(2);
		if (d.length() < 6) return "***";
		return d.substring(0, 3) + " *** **" + d.substring(d.length() - 2);
	}

	public static String reportReason(Object v) {
		String s = v == null ? "" : v.toString().trim();
		if (s.length() < 3) throw new IllegalArgumentException("Tell us what went wrong");
		return s.length() > 500 ? s.substring(0, 500) : s;
	}

	public static boolean hideAfterReports(int reports) {
		return reports >= REPORTS_TO_HIDE;
	}

	/** The ride-home reminder goes out in the 45 minutes before the event ends. */
	public static boolean reminderDue(Instant now, Instant end) {
		return end != null && !now.isAfter(end) && now.plusSeconds(45 * 60).isAfter(end);
	}

	private static String enc(String s) {
		return URLEncoder.encode(s == null ? "" : s, StandardCharsets.UTF_8);
	}

	/** Uber universal link with the venue as drop-off (toVenue) or as pickup (ride home). */
	public static String uberLink(String venue, String address, BigDecimal lat, BigDecimal lng, boolean toVenue) {
		String side = toVenue ? "dropoff" : "pickup";
		StringBuilder b = new StringBuilder("https://m.uber.com/ul/?action=setPickup");
		if (toVenue) b.append("&pickup=my_location");
		b.append('&').append(side).append("[nickname]=").append(enc(venue));
		b.append('&').append(side).append("[formatted_address]=").append(enc(address));
		if (lat != null && lng != null) {
			b.append('&').append(side).append("[latitude]=").append(lat.toPlainString());
			b.append('&').append(side).append("[longitude]=").append(lng.toPlainString());
		}
		return b.toString();
	}

	/** Bolt has no documented address parameters, so the link opens the app and the UI shows the address to paste. */
	public static String boltLink() {
		return "https://bolt.eu/en/ride/";
	}

	private static int toInt(Object v, String label) {
		try {
			return Integer.parseInt(String.valueOf(v).trim());
		} catch (RuntimeException e) {
			throw new IllegalArgumentException(label + " must be a whole number");
		}
	}
}

package za.vula.api.conversion;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.Set;
import java.util.regex.Pattern;

/** Pure rules for abandoned-cart reminders and organiser tracking pixels. */
public final class ConversionRules {
	private ConversionRules() {
	}

	public static final Set<String> CHANNELS = Set.of("whatsapp", "sms", "email");
	/** Wait this long after the hold lapses before reminding, and never remind after this window. */
	public static final Duration WAIT = Duration.ofMinutes(20);
	public static final Duration WINDOW = Duration.ofHours(24);
	private static final Pattern META = Pattern.compile("^\\d{8,20}$");
	private static final Pattern GOOGLE = Pattern.compile("^(G|AW|GT)-[A-Z0-9]{4,20}$");

	public static String channel(String c) {
		String v = c == null ? "" : c.trim().toLowerCase();
		if (!CHANNELS.contains(v)) {
			throw new IllegalArgumentException("Choose WhatsApp, SMS or email");
		}
		return v;
	}

	/** One reminder, opt-in only, for an expired cart, only when the buyer has not bought for that event since. */
	public static boolean due(String status, boolean optIn, OffsetDateTime remindedAt, OffsetDateTime holdExpiresAt,
			boolean boughtSince, boolean eventOnSale, OffsetDateTime now) {
		if (!optIn || remindedAt != null || boughtSince || !eventOnSale || holdExpiresAt == null) {
			return false;
		}
		if (!"expired".equals(status)) {
			return false;
		}
		OffsetDateTime from = holdExpiresAt.plus(WAIT);
		return !now.isBefore(from) && now.isBefore(holdExpiresAt.plus(WINDOW));
	}

	public static String message(String eventTitle, String link) {
		return "Your Azantix tickets for " + eventTitle + " are no longer held. Tickets are still available: " + link
				+ " Reply STOP to stop these reminders.";
	}

	public static String metaPixel(String v) {
		String s = blank(v);
		if (s != null && !META.matcher(s).matches()) {
			throw new IllegalArgumentException("A Meta pixel ID is 8 to 20 digits");
		}
		return s;
	}

	public static String googleTag(String v) {
		String s = blank(v);
		if (s != null) {
			s = s.toUpperCase();
			if (!GOOGLE.matcher(s).matches()) {
				throw new IllegalArgumentException("A Google tag looks like G-XXXXXXX or AW-XXXXXXX");
			}
		}
		return s;
	}

	private static String blank(String v) {
		return v == null || v.isBlank() ? null : v.trim();
	}
}

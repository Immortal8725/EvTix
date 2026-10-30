package za.vula.api.growth;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.Locale;
import java.util.Set;

/** Pure rules for organiser growth: UTM clean-up, campaigns, trending and Featured pricing. */
public final class GrowthRules {
	private GrowthRules() {
	}

	public static final Set<String> CHANNELS = Set.of("email", "sms", "whatsapp");
	public static final int SMS_MAX = 480;
	public static final int BODY_MAX = 4000;
	public static final Duration CAMPAIGN_GAP = Duration.ofHours(24);
	public static final BigDecimal FEATURED_WEEK = new BigDecimal("499.00");

	/** "Instagram " → "instagram"; only letters, digits, dot, dash and underscore; empty → null. */
	public static String utm(String raw, int max) {
		if (raw == null) {
			return null;
		}
		String s = raw.trim().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9._-]", "");
		if (s.isEmpty()) {
			return null;
		}
		return s.length() > max ? s.substring(0, max) : s;
	}

	public static String sourceLabel(String utmSource) {
		return utmSource == null || utmSource.isBlank() ? "direct" : utmSource;
	}

	public static String channel(String raw) {
		String c = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
		if (!CHANNELS.contains(c)) {
			throw new IllegalArgumentException("Send by email, SMS or WhatsApp");
		}
		return c;
	}

	/** Problem with a campaign in plain words, or null when it can go. */
	public static String problem(String channel, String subject, String body, OffsetDateTime lastSent, OffsetDateTime now) {
		if (body == null || body.isBlank()) {
			return "Write a message";
		}
		if ("sms".equals(channel) && body.length() > SMS_MAX) {
			return "Keep SMS to " + SMS_MAX + " characters";
		}
		if (body.length() > BODY_MAX) {
			return "Keep the message under " + BODY_MAX + " characters";
		}
		if ("email".equals(channel) && (subject == null || subject.isBlank())) {
			return "Give the email a subject";
		}
		if (lastSent != null && lastSent.plus(CAMPAIGN_GAP).isAfter(now)) {
			return "One campaign a day, so people don't opt out. Try again after " + lastSent.plus(CAMPAIGN_GAP).toLocalTime().withNano(0);
		}
		return null;
	}

	/** Every campaign says who it is from and how to stop, as POPIA s69 asks. */
	public static String withOptOut(String channel, String organiser, String body) {
		String from = organiser == null || organiser.isBlank() ? "the organiser" : organiser;
		return switch (channel) {
			case "email" -> body.trim() + "\n\n—\nYou get this because you said yes to news from " + from
					+ " on Azantix. Unsubscribe any time under Settings → Privacy.";
			default -> from + ": " + body.trim() + " Reply STOP to opt out.";
		};
	}

	/** Trending score: recent tickets count most, interest a bit, and older sales fade. */
	public static double trendingScore(long tickets24h, long tickets7d, long interested) {
		return tickets24h * 3.0 + Math.max(0, tickets7d - tickets24h) + interested * 0.5;
	}

	public static BigDecimal featuredPrice(int weeks) {
		if (weeks < 1 || weeks > 8) {
			throw new IllegalArgumentException("Feature for 1 to 8 weeks");
		}
		BigDecimal total = FEATURED_WEEK.multiply(BigDecimal.valueOf(weeks));
		// 4 weeks or more: 20% off.
		return weeks >= 4 ? total.multiply(new BigDecimal("0.80")).setScale(2, java.math.RoundingMode.HALF_UP) : total;
	}
}

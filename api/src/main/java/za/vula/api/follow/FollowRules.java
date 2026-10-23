package za.vula.api.follow;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Locale;
import java.util.Set;
import za.vula.api.common.ApiException;

/** Pure rules for following profiles: kinds, alert dedupe and rate limits, follower presale. */
public final class FollowRules {
	private FollowRules() {}

	public static final Set<String> KINDS = Set.of("artist", "organiser", "venue");
	public static final Set<String> ALERTS = Set.of("announce", "onsale", "low_stock", "reminder", "wall");
	/** A fan never gets more than this many follow alerts in 24 hours, across every profile. */
	public static final int MAX_ALERTS_PER_DAY = 6;
	/** Low stock means fewer than 10% of tickets left. */
	public static final double LOW_STOCK_SHARE = 0.10;
	/** A follower presale may open at most 7 days before public sale, and must run at least 15 minutes. */
	public static final int PRESALE_MAX_DAYS = 7;
	public static final int PRESALE_MIN_MINUTES = 15;
	private static final ZoneId SA = ZoneId.of("Africa/Johannesburg");

	public static String kind(String raw) {
		String k = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
		if ("organizer".equals(k)) k = "organiser";
		if (!KINDS.contains(k)) throw ApiException.bad("Choose an artist, organiser or venue");
		return k;
	}

	public static String slug(String name) {
		String base = name == null ? "" : name.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
		if (base.length() > 80) base = base.substring(0, 80).replaceAll("-$", "");
		return base.isBlank() ? "artist" : base;
	}

	/**
	 * Dedupe key for one alert. Event alerts fire once per fan per event per type, whichever profile caused them
	 * (a fan who follows the organiser and the headliner hears once). Wall alerts fire once per profile per SA day.
	 */
	public static String dedupeKey(String alert, java.util.UUID userId, String kind, java.util.UUID profileId,
			java.util.UUID eventId, OffsetDateTime now) {
		if (!ALERTS.contains(alert)) throw new IllegalArgumentException("unknown alert " + alert);
		if ("wall".equals(alert)) {
			return "wall:" + userId + ":" + kind + ":" + profileId + ":" + now.atZoneSameInstant(SA).toLocalDate();
		}
		return alert + ":" + userId + ":" + eventId;
	}

	public static boolean underDailyCap(long sentInLast24h) {
		return sentInLast24h < MAX_ALERTS_PER_DAY;
	}

	public static boolean lowStock(long available, long total) {
		return total > 0 && available > 0 && available < total * LOW_STOCK_SHARE;
	}

	/** The 24h reminder goes out when the event starts within the next 24 hours (and has not started). */
	public static boolean reminderDue(OffsetDateTime start, OffsetDateTime now) {
		return start != null && start.isAfter(now) && !start.isAfter(now.plusHours(24));
	}

	public record Presale(OffsetDateTime followersAt, OffsetDateTime publicAt) {}

	public static void validatePresale(Presale p, OffsetDateTime now) {
		if (p.followersAt() == null || p.publicAt() == null) throw ApiException.bad("Set when followers and the public can buy");
		if (!p.followersAt().isBefore(p.publicAt().minusMinutes(PRESALE_MIN_MINUTES - 1))) {
			throw ApiException.bad("The follower presale must start at least " + PRESALE_MIN_MINUTES + " minutes before public sale");
		}
		if (p.followersAt().isBefore(p.publicAt().minusDays(PRESALE_MAX_DAYS))) {
			throw ApiException.bad("A follower presale can run for at most " + PRESALE_MAX_DAYS + " days");
		}
		if (p.publicAt().isBefore(now)) throw ApiException.bad("Public sale must be in the future");
	}

	public enum Gate { OPEN, FOLLOWERS_ONLY, NOT_YET }

	/** What the presale window means right now. No window means the normal sale rules apply. */
	public static Gate gate(Presale p, OffsetDateTime now) {
		if (p == null || p.followersAt() == null || p.publicAt() == null) return Gate.OPEN;
		if (!now.isBefore(p.publicAt())) return Gate.OPEN;
		if (!now.isBefore(p.followersAt())) return Gate.FOLLOWERS_ONLY;
		return Gate.NOT_YET;
	}

	/** Enforced at checkout: before public sale only followers may buy, and before the presale nobody may. */
	public static void requireMayBuy(Presale p, boolean follower, OffsetDateTime now) {
		switch (gate(p, now)) {
			case OPEN -> {}
			case FOLLOWERS_ONLY -> {
				if (!follower) throw ApiException.forbidden("Followers-only presale. Follow this organiser, artist or venue to buy now, or wait for public sale.");
			}
			case NOT_YET -> throw ApiException.bad("Tickets are not on sale yet");
		}
	}

	public static String alertText(String alert, String profileName, String eventTitle) {
		return switch (alert) {
			case "announce" -> profileName + " announced " + eventTitle + ".";
			case "onsale" -> eventTitle + " is on sale now.";
			case "low_stock" -> "Fewer than 10% of tickets left for " + eventTitle + ".";
			case "reminder" -> eventTitle + " starts within 24 hours.";
			case "wall" -> profileName + " posted a new video" + (eventTitle == null || eventTitle.isBlank() ? "." : " about " + eventTitle + ".");
			default -> throw new IllegalArgumentException(alert);
		};
	}
}

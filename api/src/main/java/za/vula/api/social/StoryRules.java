package za.vula.api.social;

import java.time.DayOfWeek;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import za.vula.api.common.ApiException;

/**
 * Pure validation and schedule helpers for server-backed 24-hour Stories and
 * Premier Promoter (Tier 3) Recurring Stories. No database access, so every rule is unit-testable.
 */
public final class StoryRules {
	public static final ZoneId SAST = ZoneId.of("Africa/Johannesburg");
	public static final int MAX_CAPTION = 280;
	public static final int MAX_REPLY = 280;
	public static final int MAX_IMAGE_URL = 1000;

	public static final String NONE = "NONE";
	public static final String DAILY = "DAILY";
	public static final String WEEKLY = "WEEKLY";

	/** Monday-first order, matching how schedules are shown ("Mon, Tue, ..."). */
	public static final List<String> WEEK_DAYS = List.of("MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN");
	public static final Set<String> EMOJIS = Set.of("HEART", "FIRE", "CLAP", "LAUGH", "HYPE");
	public static final Set<String> BACKGROUNDS = Set.of("obsidian", "charcoal", "gold", "emerald");

	private static final Pattern RELATIVE_MEDIA = Pattern.compile("^/api/v1/(media|uploads)/[A-Za-z0-9_./-]{1,240}$");
	private static final Pattern ABSOLUTE_HTTP = Pattern.compile("^https?://[^\\s/$.?#][^\\s]*$", Pattern.CASE_INSENSITIVE);

	private StoryRules() {}

	public record Content(String imageUrl, String caption) {}

	/** A story needs a photo or a caption (or both). Caption is capped at 280 characters. */
	public static Content validateContent(String rawImageUrl, String rawCaption) {
		String image = cleanImageUrl(rawImageUrl);
		String caption = rawCaption == null ? null : rawCaption.trim();
		if (caption != null && caption.isEmpty()) {
			caption = null;
		}
		if (caption != null && caption.length() > MAX_CAPTION) {
			throw ApiException.bad("Story captions can be up to " + MAX_CAPTION + " characters.");
		}
		if (image == null && caption == null) {
			throw ApiException.bad("Add a photo or write a caption for your story.");
		}
		return new Content(image, caption);
	}

	/** Accepts http(s) links and our own uploaded media paths; rejects javascript:, data: and traversal. */
	public static String cleanImageUrl(String raw) {
		if (raw == null) {
			return null;
		}
		String s = raw.trim();
		if (s.isEmpty()) {
			return null;
		}
		if (s.length() > MAX_IMAGE_URL) {
			throw ApiException.bad("Story photo link is too long.");
		}
		if (s.contains("..") || s.chars().anyMatch(Character::isWhitespace)) {
			throw ApiException.bad("Story photo must be an uploaded image or an http(s) link.");
		}
		if (ABSOLUTE_HTTP.matcher(s).matches() || RELATIVE_MEDIA.matcher(s).matches()) {
			return s;
		}
		throw ApiException.bad("Story photo must be an uploaded image or an http(s) link.");
	}

	/** Background swatch key for text-only stories; photos drop the background. Unknown keys are rejected. */
	public static String cleanBackground(String raw, boolean hasImage) {
		if (raw == null || raw.isBlank()) {
			return hasImage ? null : "obsidian";
		}
		String key = raw.trim().toLowerCase(Locale.ROOT);
		if (!BACKGROUNDS.contains(key)) {
			throw ApiException.bad("Choose a story background from the list.");
		}
		return hasImage ? null : key;
	}

	public static String validateRecurrenceRule(String raw) {
		if (raw == null || raw.isBlank()) {
			return NONE;
		}
		String rule = raw.trim().toUpperCase(Locale.ROOT);
		if (!NONE.equals(rule) && !DAILY.equals(rule) && !WEEKLY.equals(rule)) {
			throw ApiException.bad("Repeat must be NONE, DAILY or WEEKLY.");
		}
		return rule;
	}

	public static boolean isRecurring(String rule) {
		return DAILY.equals(rule) || WEEKLY.equals(rule);
	}

	/**
	 * Normalises weekly days: accepts a comma-separated string or is called with a joined list.
	 * WEEKLY needs 1-7 days from MON..SUN; the result is de-duplicated and ordered Monday-first.
	 * For NONE/DAILY the days are ignored and null is returned.
	 */
	public static String validateRecurrenceDays(String rule, String rawDays) {
		return validateRecurrenceDays(rule, splitDays(rawDays));
	}

	public static String validateRecurrenceDays(String rule, List<String> rawDays) {
		if (!WEEKLY.equals(rule)) {
			return null;
		}
		Set<String> days = new LinkedHashSet<>();
		if (rawDays != null) {
			for (String d : rawDays) {
				if (d == null || d.isBlank()) {
					continue;
				}
				String day = d.trim().toUpperCase(Locale.ROOT);
				if (day.length() > 3) {
					day = day.substring(0, 3);
				}
				if (!WEEK_DAYS.contains(day)) {
					throw ApiException.bad("Repeat days must be MON, TUE, WED, THU, FRI, SAT or SUN.");
				}
				days.add(day);
			}
		}
		if (days.isEmpty()) {
			throw ApiException.bad("Choose at least one day for a weekly recurring story.");
		}
		List<String> ordered = new ArrayList<>();
		for (String d : WEEK_DAYS) {
			if (days.contains(d)) {
				ordered.add(d);
			}
		}
		return String.join(",", ordered);
	}

	private static List<String> splitDays(String raw) {
		if (raw == null || raw.isBlank()) {
			return List.of();
		}
		return List.of(raw.split("[,\\s]+"));
	}

	public static String dayCode(DayOfWeek dow) {
		return switch (dow) {
			case MONDAY -> "MON";
			case TUESDAY -> "TUE";
			case WEDNESDAY -> "WED";
			case THURSDAY -> "THU";
			case FRIDAY -> "FRI";
			case SATURDAY -> "SAT";
			case SUNDAY -> "SUN";
		};
	}

	/**
	 * Whether a recurring story's schedule includes the given moment, evaluated in South African time.
	 * DAILY is active every day; WEEKLY only on its listed days. Tier and pause state are checked separately.
	 */
	public static boolean isRecurringActiveOn(String rule, String days, ZonedDateTime nowInSast) {
		if (rule == null || nowInSast == null) {
			return false;
		}
		String r = rule.trim().toUpperCase(Locale.ROOT);
		if (DAILY.equals(r)) {
			return true;
		}
		if (!WEEKLY.equals(r) || days == null || days.isBlank()) {
			return false;
		}
		String today = dayCode(nowInSast.withZoneSameInstant(SAST).getDayOfWeek());
		for (String d : days.split(",")) {
			if (today.equals(d.trim().toUpperCase(Locale.ROOT))) {
				return true;
			}
		}
		return false;
	}

	public static String validateEmoji(String raw) {
		if (raw == null || raw.isBlank()) {
			throw ApiException.bad("Choose a reaction.");
		}
		String e = raw.trim().toUpperCase(Locale.ROOT);
		if (!EMOJIS.contains(e)) {
			throw ApiException.bad("Reaction must be HEART, FIRE, CLAP, LAUGH or HYPE.");
		}
		return e;
	}

	public static String validateReply(String raw) {
		String body = raw == null ? "" : raw.trim();
		if (body.isEmpty()) {
			throw ApiException.bad("Write a reply first.");
		}
		if (body.length() > MAX_REPLY) {
			throw ApiException.bad("Replies can be up to " + MAX_REPLY + " characters.");
		}
		return body;
	}
}

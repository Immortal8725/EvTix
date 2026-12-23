package za.vula.api.social;

import java.security.SecureRandom;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import za.vula.api.common.ApiException;

/** Pure validation and domain rules for Azantix Social Phases 2 (DMs), 3 (Squads) and 4 (Communities, Close Friends, Mentions). */
public final class SocialPhasesRules {
	public static final String THREAD_ACTIVE = "ACTIVE";
	public static final String THREAD_REQUEST = "REQUEST";
	public static final String THREAD_DECLINED = "DECLINED";

	public static final Set<String> RSVP_STATUSES = Set.of("GOING", "INTERESTED", "DECIDING");
	public static final Set<String> COMMUNITY_CATEGORIES = Set.of("CITY", "CAMPUS", "INTEREST");
	public static final Set<String> ATTENDANCE_VISIBILITY = Set.of("PUBLIC", "FRIENDS", "CLOSE_FRIENDS");

	private static final Pattern MENTION_PATTERN = Pattern.compile("(?<![A-Za-z0-9._])@([a-zA-Z0-9](?:[a-zA-Z0-9._]{1,28}[a-zA-Z0-9]))");
	private static final String INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
	private static final SecureRandom RNG = new SecureRandom();

	public static final String TICK_SENT = "SENT";
	public static final String TICK_DELIVERED = "DELIVERED";
	public static final String TICK_READ = "READ";

	private SocialPhasesRules() {}

	/** Canonical ordering for a 1-on-1 DM pair so UNIQUE(user_a_id, user_b_id) holds regardless of who starts. */
	public static UUID[] orderedPair(UUID first, UUID second) {
		if (first == null || second == null || first.equals(second)) {
			throw ApiException.bad("Choose another person to message.");
		}
		return first.toString().compareTo(second.toString()) < 0
				? new UUID[] { first, second }
				: new UUID[] { second, first };
	}

	public static String initialThreadStatus(boolean mutualFriends) {
		return mutualFriends ? THREAD_ACTIVE : THREAD_REQUEST;
	}

	public static String validateMessageBody(String raw, boolean hasShare) {
		String s = raw == null ? "" : raw.trim();
		if (s.isEmpty() && !hasShare) {
			throw ApiException.bad("Write a message or attach an event.");
		}
		if (s.length() > 1000) {
			throw ApiException.bad("Message must be 1000 characters or fewer.");
		}
		return s;
	}

	public static String validateSquadName(String raw) {
		String s = raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
		if (s.length() < 2 || s.length() > 80) {
			throw ApiException.bad("Squad name must be between 2 and 80 characters.");
		}
		return s;
	}

	public static String validateSquadDescription(String raw) {
		if (raw == null) return "";
		String s = raw.trim();
		if (s.length() > 240) {
			throw ApiException.bad("Squad description must be 240 characters or fewer.");
		}
		return s;
	}

	public static String validateRsvp(String raw) {
		String s = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
		if (!RSVP_STATUSES.contains(s)) {
			throw ApiException.bad("RSVP must be GOING, INTERESTED or DECIDING.");
		}
		return s;
	}

	public static String generateInviteCode() {
		StringBuilder sb = new StringBuilder(8);
		for (int i = 0; i < 8; i++) {
			sb.append(INVITE_ALPHABET.charAt(RNG.nextInt(INVITE_ALPHABET.length())));
		}
		return sb.toString();
	}

	public static String validatePollQuestion(String raw) {
		String s = raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
		if (s.length() < 3 || s.length() > 160) {
			throw ApiException.bad("Poll question must be between 3 and 160 characters.");
		}
		return s;
	}

	public static String validatePollOption(String raw) {
		String s = raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
		if (s.isEmpty() || s.length() > 120) {
			throw ApiException.bad("Each poll option must be between 1 and 120 characters.");
		}
		return s;
	}

	public static String validateCommunityName(String raw) {
		String s = raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
		if (s.length() < 3 || s.length() > 80) {
			throw ApiException.bad("Club name must be between 3 and 80 characters.");
		}
		return s;
	}

	public static String validateCommunityCategory(String raw) {
		String s = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
		if (!COMMUNITY_CATEGORIES.contains(s)) {
			throw ApiException.bad("Category must be CITY, CAMPUS or INTEREST.");
		}
		return s;
	}

	public static String slugifyCommunity(String name) {
		String base = validateCommunityName(name)
				.toLowerCase(Locale.ROOT)
				.replaceAll("[^a-z0-9]+", "-")
				.replaceAll("^-+|-+$", "");
		if (base.length() < 3) base = "club";
		return base.length() > 48 ? base.substring(0, 48) : base;
	}

	public static String validateAttendanceVisibility(String raw) {
		String s = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
		if (!ATTENDANCE_VISIBILITY.contains(s)) {
			throw ApiException.bad("Visibility must be PUBLIC, FRIENDS or CLOSE_FRIENDS.");
		}
		return s;
	}

	/** Extracts up to 10 unique lowercase @handle tokens from free text. */
	public static List<String> extractMentions(String text) {
		if (text == null || text.isBlank()) return List.of();
		Set<String> found = new LinkedHashSet<>();
		Matcher m = MENTION_PATTERN.matcher(text);
		while (m.find() && found.size() < 10) {
			String h = m.group(1).toLowerCase(Locale.ROOT);
			if (!h.contains("..")) {
				found.add(h);
			}
		}
		return List.copyOf(found);
	}

	/**
	 * WhatsApp-style tick for a message saved on the server: READ once it has been seen
	 * (1-on-1: read_at set; squad: every other member opened the chat after it), otherwise DELIVERED.
	 * SENT is only the optimistic client state before the server confirms the send.
	 */
	public static String tickState(boolean seen) {
		return seen ? TICK_READ : TICK_DELIVERED;
	}
}

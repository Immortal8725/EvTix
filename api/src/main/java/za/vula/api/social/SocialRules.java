package za.vula.api.social;

import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import za.vula.api.common.ApiException;

/** Validation and relationship rules for Azantix public profiles and follows. */
public final class SocialRules {
	public static final String STATUS_NONE = "NONE";
	public static final String STATUS_PENDING = "PENDING";
	public static final String STATUS_ACCEPTED = "ACCEPTED";

	public static final int MIN_HANDLE = 3;
	public static final int MAX_HANDLE = 30;
	public static final int MAX_DISPLAY_NAME = 80;
	public static final int MAX_BIO = 200;
	public static final int MAX_AVATAR_URL = 2048;
	public static final int MAX_AVATAR_DATA_URL = 350_000;

	private static final Pattern HANDLE_PATTERN = Pattern.compile("^[a-z0-9](?:[a-z0-9._]{1,28}[a-z0-9])$");
	private static final Pattern DATA_IMAGE_PATTERN = Pattern.compile("^data:image/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$");

	private static final Set<String> RESERVED_HANDLES = Set.of(
			"admin", "support", "azantix", "help", "explore", "tickets", "login",
			"events", "account", "api", "u", "o", "v", "me", "search",
			"following", "followers", "notifications", "settings", "staff",
			"organiser", "organizer", "artist", "venue", "blog", "resale",
			"campus", "invite", "privacy", "terms", "status", "scanner", "door"
	);

	private SocialRules() {}

	public static String normalizeHandle(String raw) {
		if (raw == null) return "";
		String s = raw.trim();
		while (s.startsWith("@")) {
			s = s.substring(1).trim();
		}
		return s.toLowerCase(Locale.ROOT);
	}

	public static String validateHandle(String raw) {
		String h = normalizeHandle(raw);
		if (h.length() < MIN_HANDLE || h.length() > MAX_HANDLE) {
			throw ApiException.bad("Handle must be between 3 and 30 characters.");
		}
		if (!HANDLE_PATTERN.matcher(h).matches() || h.contains("..")) {
			throw ApiException.bad("Handle may use lowercase letters, numbers, dots and underscores only.");
		}
		if (RESERVED_HANDLES.contains(h)) {
			throw ApiException.bad("That handle is reserved. Please choose another.");
		}
		return h;
	}

	public static String defaultHandleBase(String firstName, String lastName, String email) {
		String seed = "";
		if (firstName != null && !firstName.isBlank()) {
			seed = firstName.trim();
			if (lastName != null && !lastName.isBlank()) {
				seed = seed + "_" + lastName.trim();
			}
		} else if (email != null && !email.isBlank()) {
			int at = email.indexOf('@');
			seed = at > 0 ? email.substring(0, at) : email;
		}
		String cleaned = seed.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9_]+", "");
		cleaned = cleaned.replaceAll("^_+|_+$", "");
		if (cleaned.length() < 3) {
			cleaned = "member";
		}
		if (cleaned.length() > 20) {
			cleaned = cleaned.substring(0, 20);
		}
		if (RESERVED_HANDLES.contains(cleaned)) {
			cleaned = cleaned + "_za";
		}
		return cleaned;
	}

	public static String defaultDisplayName(String firstName, String lastName, String handle) {
		String combined = ((firstName == null ? "" : firstName.trim()) + " " + (lastName == null ? "" : lastName.trim())).trim();
		if (!combined.isBlank()) {
			return combined.length() > MAX_DISPLAY_NAME ? combined.substring(0, MAX_DISPLAY_NAME) : combined;
		}
		return handle != null && !handle.isBlank() ? "@" + handle : "Azantix member";
	}

	public static String validateDisplayName(String raw) {
		String s = raw == null ? "" : raw.trim().replaceAll("\s+", " ");
		if (s.isEmpty() || s.length() > MAX_DISPLAY_NAME) {
			throw ApiException.bad("Display name must be between 1 and 80 characters.");
		}
		return s;
	}

	public static String validateBio(String raw) {
		if (raw == null) return "";
		String s = raw.trim();
		if (s.length() > MAX_BIO) {
			throw ApiException.bad("Bio must be 200 characters or fewer.");
		}
		return s;
	}

	public static String validateAvatarUrl(String raw) {
		if (raw == null) return null;
		String s = raw.trim();
		if (s.isEmpty()) return null;
		if (s.startsWith("https://")) {
			if (s.length() > MAX_AVATAR_URL) {
				throw ApiException.bad("Profile photo link is too long.");
			}
			return s;
		}
		if (s.startsWith("data:image/")) {
			if (s.length() > MAX_AVATAR_DATA_URL) {
				throw ApiException.bad("Profile photo is too large. Please choose a smaller image.");
			}
			if (!DATA_IMAGE_PATTERN.matcher(s).matches()) {
				throw ApiException.bad("Profile photo must be a JPEG, PNG or WebP image.");
			}
			return s;
		}
		throw ApiException.bad("Profile photo must be an uploaded image or an https link.");
	}

	public static String initialFollowStatus(boolean targetIsPrivate, String existingStatus) {
		if (STATUS_ACCEPTED.equals(existingStatus)) {
			return STATUS_ACCEPTED;
		}
		return targetIsPrivate ? STATUS_PENDING : STATUS_ACCEPTED;
	}

	public static boolean isFriend(String outgoingStatus, String incomingStatus) {
		return STATUS_ACCEPTED.equals(outgoingStatus) && STATUS_ACCEPTED.equals(incomingStatus);
	}

	public static boolean canViewPrivateLists(boolean targetIsPrivate, boolean isSelf, String followStatus) {
		return !targetIsPrivate || isSelf || STATUS_ACCEPTED.equals(followStatus);
	}

	public static int clampLimit(int requested, int defaultVal, int maxVal) {
		if (requested <= 0) return defaultVal;
		return Math.min(requested, maxVal);
	}
}

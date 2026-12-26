package za.vula.api.rsvp;

import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.Locale;
import java.util.UUID;
import za.vula.api.common.ApiException;

/** Pure validation, access, capacity, and formatting rules for RSVP, Tables & Restaurant Reservations. */
public final class RsvpRules {
	public static final String KIND_PARTY = "PARTY";
	public static final String KIND_RESTAURANT = "RESTAURANT";

	public static final String VIS_INVITE_ONLY = "INVITE_ONLY";
	public static final String VIS_PUBLIC = "PUBLIC";

	public static final String STATUS_GOING = "GOING";
	public static final String STATUS_MAYBE = "MAYBE";
	public static final String STATUS_DECLINED = "DECLINED";
	public static final String STATUS_INVITED = "INVITED";
	public static final String STATUS_WAITLIST = "WAITLIST";

	public static final String SEATING_PICK_YOUR_OWN = "PICK_YOUR_OWN";
	public static final String SEATING_HOST_ASSIGNED = "HOST_ASSIGNED";
	public static final String FREE_STYLE_TABLE = "Free Style";
	public static final String PRIVATE_GUEST = "Private guest";
	public static final String WAITLIST_MESSAGE = "Event is full — you're on the waitlist!";

	public static final String REQ_NONE = "NONE";
	public static final String REQ_PENDING = "PENDING";
	public static final String REQ_APPROVED = "APPROVED";
	public static final String REQ_DECLINED = "DECLINED";

	public static final String ACTION_APPROVE = "APPROVE";
	public static final String ACTION_DECLINE = "DECLINE";
	public static final String ACTION_ASSIGN = "ASSIGN";
	public static final String ACTION_PROMOTE = "PROMOTE";

	public static final int MAX_TITLE_LEN = 120;
	public static final int MAX_DESC_LEN = 1200;
	public static final int MAX_VENUE_LEN = 120;
	public static final int MAX_CITY_LEN = 80;
	public static final int MAX_THEME_LEN = 80;
	public static final int MAX_TABLE_NAME_LEN = 60;
	public static final int MAX_NOTE_LEN = 400;
	public static final int MAX_TIME_LEN = 60;
	public static final int MAX_TABLES_CREATE = 40;
	public static final int MAX_TABLE_CAPACITY = 200;
	public static final int MAX_PARTY_SIZE = 50;

	private static final char[] CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".toCharArray();
	private static final SecureRandom RNG = new SecureRandom();

	private RsvpRules() {}

	public static String normalizeKind(String raw) {
		if (raw == null || raw.isBlank()) return KIND_PARTY;
		String up = raw.trim().toUpperCase(Locale.ROOT);
		return switch (up) {
			case KIND_PARTY -> KIND_PARTY;
			case KIND_RESTAURANT -> KIND_RESTAURANT;
			default -> throw ApiException.bad("Gathering kind must be PARTY or RESTAURANT.");
		};
	}

	public static String normalizeVisibility(String raw, String kind) {
		if (raw == null || raw.isBlank()) {
			return KIND_RESTAURANT.equals(kind) ? VIS_PUBLIC : VIS_INVITE_ONLY;
		}
		String up = raw.trim().toUpperCase(Locale.ROOT);
		return switch (up) {
			case VIS_INVITE_ONLY -> VIS_INVITE_ONLY;
			case VIS_PUBLIC -> VIS_PUBLIC;
			default -> throw ApiException.bad("Visibility must be INVITE_ONLY or PUBLIC.");
		};
	}

	public static String requireTitle(String raw) {
		String t = cleanLine(raw);
		if (t.isEmpty()) {
			throw ApiException.bad("Please enter a title for your party or reservation page.");
		}
		if (t.length() > MAX_TITLE_LEN) {
			throw ApiException.bad("Title must be at most " + MAX_TITLE_LEN + " characters.");
		}
		return t;
	}

	public static String cleanDescription(String raw) {
		if (raw == null) return "";
		String d = raw.trim();
		if (d.length() > MAX_DESC_LEN) {
			throw ApiException.bad("Description must be at most " + MAX_DESC_LEN + " characters.");
		}
		return d;
	}

	public static String cleanPosterUrl(String raw) {
		if (raw == null || raw.isBlank()) return null;
		String u = raw.trim();
		if (u.length() > 600) {
			throw ApiException.bad("Poster URL is too long.");
		}
		if (!(u.startsWith("https://") || u.startsWith("http://") || u.startsWith("/api/v1/media/"))) {
			throw ApiException.bad("Poster URL must be an uploaded photo or https:// link.");
		}
		return u;
	}

	public static String cleanVenue(String raw) {
		String v = cleanLine(raw);
		if (v.length() > MAX_VENUE_LEN) {
			throw ApiException.bad("Venue name must be at most " + MAX_VENUE_LEN + " characters.");
		}
		return v;
	}

	public static String cleanCity(String raw) {
		String c = cleanLine(raw);
		if (c.length() > MAX_CITY_LEN) {
			throw ApiException.bad("City must be at most " + MAX_CITY_LEN + " characters.");
		}
		return c;
	}

	public static String cleanThemeLabel(String raw) {
		String t = cleanLine(raw);
		if (t.length() > MAX_THEME_LEN) {
			throw ApiException.bad("Theme / dress code must be at most " + MAX_THEME_LEN + " characters.");
		}
		return t;
	}

	public static OffsetDateTime parseEventDate(String raw) {
		if (raw == null || raw.isBlank()) return null;
		String s = raw.trim();
		try {
			return OffsetDateTime.parse(s);
		} catch (DateTimeParseException first) {
			// Accept local datetime strings like 2026-12-31T18:00 by assuming SAST (+02:00)
			try {
				if (s.length() == 16 && s.charAt(10) == 'T') {
					return OffsetDateTime.parse(s + ":00+02:00");
				}
				if (s.length() == 19 && s.charAt(10) == 'T') {
					return OffsetDateTime.parse(s + "+02:00");
				}
				if (s.length() == 10) {
					return OffsetDateTime.parse(s + "T18:00:00+02:00");
				}
			} catch (DateTimeParseException ignored) {
				// fall through
			}
			throw ApiException.bad("Event date must be a valid ISO date/time.");
		}
	}

	public static String requireTableName(String raw) {
		String n = cleanLine(raw);
		if (n.isEmpty()) {
			throw ApiException.bad("Table name is required.");
		}
		if (n.length() > MAX_TABLE_NAME_LEN) {
			throw ApiException.bad("Table name must be at most " + MAX_TABLE_NAME_LEN + " characters.");
		}
		return n;
	}

	public static int cleanCapacity(Integer raw) {
		int cap = raw == null ? 8 : raw;
		if (cap < 1 || cap > MAX_TABLE_CAPACITY) {
			throw ApiException.bad("Table capacity must be between 1 and " + MAX_TABLE_CAPACITY + " seats.");
		}
		return cap;
	}

	public static int cleanPartySize(Integer raw) {
		int size = raw == null ? 1 : raw;
		if (size < 1 || size > MAX_PARTY_SIZE) {
			throw ApiException.bad("Party size must be between 1 and " + MAX_PARTY_SIZE + " guests.");
		}
		return size;
	}

	public static String cleanReservationTime(String raw) {
		if (raw == null || raw.isBlank()) return null;
		String t = cleanLine(raw);
		if (t.length() > MAX_TIME_LEN) {
			throw ApiException.bad("Reservation time must be at most " + MAX_TIME_LEN + " characters.");
		}
		return t;
	}

	public static String cleanNote(String raw) {
		if (raw == null) return "";
		String n = raw.trim();
		if (n.length() > MAX_NOTE_LEN) {
			throw ApiException.bad("Note must be at most " + MAX_NOTE_LEN + " characters.");
		}
		return n;
	}

	public static String normalizeRsvpStatus(String raw) {
		if (raw == null || raw.isBlank()) return STATUS_GOING;
		String up = raw.trim().toUpperCase(Locale.ROOT);
		return switch (up) {
			case STATUS_GOING -> STATUS_GOING;
			case STATUS_MAYBE -> STATUS_MAYBE;
			case STATUS_DECLINED, "CANT_MAKE_IT", "NO" -> STATUS_DECLINED;
			default -> throw ApiException.bad("RSVP status must be GOING, MAYBE, or DECLINED.");
		};
	}

	public static String normalizeDecisionAction(String raw) {
		if (raw == null || raw.isBlank()) {
			throw ApiException.bad("Action is required (APPROVE, DECLINE, or ASSIGN).");
		}
		String up = raw.trim().toUpperCase(Locale.ROOT);
		return switch (up) {
			case ACTION_APPROVE -> ACTION_APPROVE;
			case ACTION_DECLINE -> ACTION_DECLINE;
			case ACTION_ASSIGN -> ACTION_ASSIGN;
			case ACTION_PROMOTE -> ACTION_PROMOTE;
			default -> throw ApiException.bad("Action must be APPROVE, DECLINE, ASSIGN, or PROMOTE.");
		};
	}

	public static String normalizeSeatingMode(String raw) {
		if (raw == null || raw.isBlank()) return SEATING_PICK_YOUR_OWN;
		String up = raw.trim().toUpperCase(Locale.ROOT).replace('-', '_').replace(' ', '_');
		return switch (up) {
			case SEATING_PICK_YOUR_OWN, "PICK", "OWN" -> SEATING_PICK_YOUR_OWN;
			case SEATING_HOST_ASSIGNED, "HOST", "ASSIGNED" -> SEATING_HOST_ASSIGNED;
			default -> throw ApiException.bad("Seating mode must be PICK_YOUR_OWN or HOST_ASSIGNED.");
		};
	}

	public static Integer cleanMaxCapacity(Integer raw) {
		if (raw == null) return null;
		if (raw < 1 || raw > 10000) {
			throw ApiException.bad("Event capacity must be between 1 and 10000 guests.");
		}
		return raw;
	}

	/** True when adding this party to the current GOING headcount would exceed the event capacity. */
	public static boolean wouldExceedEventCapacity(Integer maxCapacity, int goingExcludingGuest, int partySize) {
		if (maxCapacity == null) return false;
		return goingExcludingGuest + partySize > maxCapacity;
	}

	public static String cleanHandle(String raw) {
		if (raw == null) return "";
		String h = raw.trim().replaceFirst("^@+", "").toLowerCase(Locale.ROOT);
		return h.matches("[a-z0-9._]{1,40}") ? h : "";
	}

	public static String buildSlug(String title) {
		String base = cleanLine(title)
				.toLowerCase(Locale.ROOT)
				.replaceAll("[^a-z0-9]+", "-")
				.replaceAll("^-+|-+$", "");
		if (base.isEmpty()) base = "gathering";
		if (base.length() > 42) base = base.substring(0, 42).replaceAll("-+$", "");
		return base + "-" + randomCode(6).toLowerCase(Locale.ROOT);
	}

	public static String generateInviteCode() {
		return randomCode(10);
	}

	public static boolean canViewGathering(
			String visibility,
			UUID hostUserId,
			String inviteCode,
			UUID viewerId,
			boolean viewerIsGuest,
			String suppliedCode) {
		if (VIS_PUBLIC.equals(visibility)) return true;
		if (viewerId != null && viewerId.equals(hostUserId)) return true;
		if (viewerIsGuest) return true;
		return suppliedCode != null && !suppliedCode.isBlank()
				&& inviteCode != null && inviteCode.equalsIgnoreCase(suppliedCode.trim());
	}

	public static void requireSeatCapacity(int currentSeatedExcludingGuest, int guestPartySize, int tableCapacity, String tableName) {
		int after = currentSeatedExcludingGuest + guestPartySize;
		if (after > tableCapacity) {
			int left = Math.max(0, tableCapacity - currentSeatedExcludingGuest);
			throw ApiException.bad(tableName + " only has " + left + " seat" + (left == 1 ? "" : "s")
					+ " left (needs " + guestPartySize + ").");
		}
	}

	public static String formatInviteDm(String title, String venueName, String themeLabel, String invitePath) {
		StringBuilder sb = new StringBuilder();
		sb.append("You're invited to ").append(title).append("!");
		if (venueName != null && !venueName.isBlank()) {
			sb.append("\nVenue: ").append(venueName.trim());
		}
		if (themeLabel != null && !themeLabel.isBlank()) {
			sb.append("\nTheme / Dress code: ").append(themeLabel.trim());
		}
		sb.append("\nRSVP & pick a table: ").append(invitePath);
		String out = sb.toString();
		return out.length() <= 900 ? out : out.substring(0, 899) + "…";
	}

	private static String cleanLine(String raw) {
		return raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
	}

	private static String randomCode(int len) {
		char[] out = new char[len];
		for (int i = 0; i < len; i++) {
			out[i] = CODE_CHARS[RNG.nextInt(CODE_CHARS.length)];
		}
		return new String(out);
	}
}

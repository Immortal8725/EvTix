package za.vula.api.shop;

import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Locale;
import java.util.UUID;
import za.vula.api.common.ApiException;

/** Pure validation, transition, and formatting rules for Service Booking & Quote Requests. */
public final class BookingRequestRules {
	public static final String STATUS_PENDING = "PENDING";
	public static final String STATUS_ACCEPTED = "ACCEPTED";
	public static final String STATUS_DECLINED = "DECLINED";
	public static final String STATUS_CANCELED = "CANCELED";

	public static final int MAX_TITLE_LEN = 140;
	public static final int MAX_CITY_LEN = 80;
	public static final int MAX_NOTES_LEN = 1000;
	public static final int MAX_PROVIDER_NOTE_LEN = 500;
	public static final long MAX_BUDGET_CENTS = 500_000_000L; // R5,000,000

	private static final DateTimeFormatter DM_DATE_FMT = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);

	private BookingRequestRules() {}

	public static void requireNotSelfBooking(UUID requesterId, UUID providerId) {
		if (requesterId == null || providerId == null) {
			throw ApiException.bad("Requester and provider are required.");
		}
		if (requesterId.equals(providerId)) {
			throw ApiException.bad("You cannot send a booking or quote request to your own storefront.");
		}
	}

	public static String requireServiceTitle(String raw) {
		String t = raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
		if (t.isEmpty()) {
			throw ApiException.bad("Please enter a service or item title for your quote request.");
		}
		if (t.length() > MAX_TITLE_LEN) {
			throw ApiException.bad("Service title must be at most " + MAX_TITLE_LEN + " characters.");
		}
		return t;
	}

	public static String cleanCity(String raw) {
		if (raw == null) return "";
		String c = raw.trim().replaceAll("\\s+", " ");
		if (c.length() > MAX_CITY_LEN) {
			throw ApiException.bad("City must be at most " + MAX_CITY_LEN + " characters.");
		}
		return c;
	}

	public static Long cleanBudgetCents(Long raw) {
		if (raw == null) return null;
		if (raw < 0) {
			throw ApiException.bad("Budget cannot be negative.");
		}
		if (raw > MAX_BUDGET_CENTS) {
			throw ApiException.bad("Budget exceeds the supported maximum.");
		}
		return raw;
	}

	public static String cleanNotes(String raw) {
		if (raw == null) return "";
		String n = raw.trim();
		if (n.length() > MAX_NOTES_LEN) {
			throw ApiException.bad("Notes must be at most " + MAX_NOTES_LEN + " characters.");
		}
		return n;
	}

	public static String cleanProviderNote(String raw) {
		if (raw == null) return "";
		String n = raw.trim();
		if (n.length() > MAX_PROVIDER_NOTE_LEN) {
			throw ApiException.bad("Reply note must be at most " + MAX_PROVIDER_NOTE_LEN + " characters.");
		}
		return n;
	}

	public static LocalDate parseRequestedDate(String raw) {
		if (raw == null || raw.isBlank()) return null;
		try {
			return LocalDate.parse(raw.trim());
		} catch (DateTimeParseException e) {
			throw ApiException.bad("Preferred date must use YYYY-MM-DD format.");
		}
	}

	public static String normalizeRespondStatus(String raw) {
		if (raw == null || raw.isBlank()) {
			throw ApiException.bad("Status is required (ACCEPTED, DECLINED, or CANCELED).");
		}
		String upper = raw.trim().toUpperCase(Locale.ROOT);
		return switch (upper) {
			case "ACCEPTED", "ACCEPT" -> STATUS_ACCEPTED;
			case "DECLINED", "DECLINE" -> STATUS_DECLINED;
			case "CANCELED", "CANCELLED", "CANCEL" -> STATUS_CANCELED;
			default -> throw ApiException.bad("Invalid booking response status: " + raw);
		};
	}

	/**
	 * Validates who can perform a status transition on a booking request.
	 * Only PENDING requests can transition:
	 * - Provider can set ACCEPTED or DECLINED.
	 * - Requester can set CANCELED.
	 */
	public static String validateRespondTransition(
			UUID actorId,
			UUID requesterId,
			UUID providerId,
			String currentStatus,
			String rawTargetStatus) {
		if (actorId == null) {
			throw ApiException.unauthorized("Sign in to respond to a booking request.");
		}
		String target = normalizeRespondStatus(rawTargetStatus);
		if (!STATUS_PENDING.equals(currentStatus)) {
			throw ApiException.bad("This booking request is already " + (currentStatus == null ? "closed" : currentStatus.toLowerCase(Locale.ROOT)) + ".");
		}
		if (STATUS_ACCEPTED.equals(target) || STATUS_DECLINED.equals(target)) {
			if (!actorId.equals(providerId)) {
				throw ApiException.forbidden("Only the service provider can accept or decline this request.");
			}
			return target;
		}
		if (STATUS_CANCELED.equals(target)) {
			if (!actorId.equals(requesterId)) {
				throw ApiException.forbidden("Only the requester can cancel this booking request.");
			}
			return target;
		}
		throw ApiException.bad("Unsupported booking request transition.");
	}

	public static String formatZar(Long cents) {
		if (cents == null) return "";
		long whole = cents / 100;
		long rem = Math.abs(cents % 100);
		NumberFormat nf = NumberFormat.getIntegerInstance(Locale.ENGLISH);
		String formatted = nf.format(whole).replace(',', ' ');
		if (rem == 0) {
			return "R" + formatted;
		}
		return String.format(Locale.ENGLISH, "R%s.%02d", formatted, rem);
	}

	public static String formatDmSummary(
			String shopName,
			String serviceTitle,
			LocalDate requestedDate,
			String city,
			Long budgetCents,
			String notes) {
		StringBuilder sb = new StringBuilder();
		sb.append("Quote request for ").append(serviceTitle);
		if (shopName != null && !shopName.isBlank()) {
			sb.append(" (").append(shopName.trim()).append(")");
		}
		if (requestedDate != null) {
			sb.append("\nDate: ").append(DM_DATE_FMT.format(requestedDate));
		}
		if (city != null && !city.isBlank()) {
			sb.append("\nCity: ").append(city.trim());
		}
		if (budgetCents != null) {
			sb.append("\nBudget: ").append(formatZar(budgetCents));
		}
		if (notes != null && !notes.isBlank()) {
			sb.append("\nNotes: ").append(notes.trim());
		}
		String out = sb.toString();
		return out.length() <= 950 ? out : out.substring(0, 949) + "…";
	}

	public static String formatDmStatusUpdate(String status, String serviceTitle, String providerNote) {
		String verb = switch (status) {
			case STATUS_ACCEPTED -> "Accepted quote request";
			case STATUS_DECLINED -> "Declined quote request";
			case STATUS_CANCELED -> "Cancelled quote request";
			default -> "Updated quote request";
		};
		StringBuilder sb = new StringBuilder();
		sb.append(verb).append(": ").append(serviceTitle);
		if (providerNote != null && !providerNote.isBlank()) {
			sb.append("\nNote: ").append(providerNote.trim());
		}
		String out = sb.toString();
		return out.length() <= 950 ? out : out.substring(0, 949) + "…";
	}
}

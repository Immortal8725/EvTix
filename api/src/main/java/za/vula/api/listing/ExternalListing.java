package za.vula.api.listing;

import java.net.URI;
import java.util.Locale;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;

/**
 * Rules for external listings: events Azantix shows but does not sell. The button links to the official seller,
 * there is no Azantix checkout, and nothing tells fans the tickets are on sale on Azantix.
 */
public final class ExternalListing {
	public static final String AZANTIX = "azantix";
	public static final String EXTERNAL = "external";
	public static final String DROP_IN = "drop_in";
	public static final String DEFAULT_LABEL = "Tickets on the official site";
	public static final String NOT_SOLD_HERE = "Tickets for this event are sold by the organiser, not on Azantix";

	private ExternalListing() {
	}

	public static boolean isExternal(Event e) {
		return e != null && EXTERNAL.equals(e.getListingType());
	}

	public static boolean isDropIn(Event e) {
		return e != null && DROP_IN.equals(e.getListingType());
	}

	public static String type(String raw) {
		if (raw == null || raw.isBlank()) return AZANTIX;
		String t = raw.trim().toLowerCase(Locale.ROOT);
		if (AZANTIX.equals(t) || EXTERNAL.equals(t) || DROP_IN.equals(t)) return t;
		throw ApiException.bad("Listing type must be azantix, external or drop_in");
	}

	/** Only a plain https link to a real host. No javascript:, data:, http:, logins in the URL or bare paths. */
	public static String url(String raw) {
		if (raw == null || raw.isBlank()) return null;
		String s = raw.trim();
		if (s.length() > 500) throw ApiException.bad("The ticket link is too long");
		URI u;
		try {
			u = new URI(s);
		} catch (Exception ex) {
			throw ApiException.bad("Add a valid ticket link that starts with https://");
		}
		String host = u.getHost();
		if (!"https".equalsIgnoreCase(u.getScheme()) || host == null || !host.contains(".") || u.getUserInfo() != null
				|| s.chars().anyMatch(c -> c < 0x21 || c == '"' || c == '<' || c == '>' || c == '\\')) {
			throw ApiException.bad("Add a valid ticket link that starts with https://");
		}
		return s;
	}

	public static String label(String raw) {
		if (raw == null || raw.isBlank()) return null;
		String s = raw.trim().replaceAll("\\s+", " ");
		if (s.length() > 80) throw ApiException.bad("Keep the button label under 80 characters");
		return s;
	}

	public static String note(String raw) {
		if (raw == null || raw.isBlank()) return null;
		String s = raw.trim();
		if (s.length() > 300) throw ApiException.bad("Keep the source note under 300 characters");
		return s;
	}

	public static String labelOrDefault(Event e) {
		return e.getExternalTicketLabel() == null || e.getExternalTicketLabel().isBlank() ? DEFAULT_LABEL : e.getExternalTicketLabel();
	}

	/** Publish rule for an external listing: a working seller link instead of an Azantix ticket type. */
	public static void requirePublishable(Event e) {
		if (e.getExternalTicketUrl() == null || e.getExternalTicketUrl().isBlank()) {
			throw ApiException.bad("Add the official ticket link before publishing");
		}
		url(e.getExternalTicketUrl());
	}

	/** Checkout, waiting list and split pay are refused: Azantix does not hold these tickets. */
	public static void requireSoldOnAzantix(Event e) {
		if (isDropIn(e)) throw ApiException.bad("This is a drop-in activity. Tickets are not required.");
		if (isExternal(e)) throw ApiException.bad(NOT_SOLD_HERE);
	}
}

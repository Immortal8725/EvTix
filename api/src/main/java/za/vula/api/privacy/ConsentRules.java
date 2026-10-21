package za.vula.api.privacy;

/**
 * POPIA section 69 for one organiser's messages:
 * <ul>
 * <li>someone who bought from this organiser is their customer and may get messages about similar events, unless they
 * opted out (every message carries "Reply STOP");</li>
 * <li>anyone else (a follower, a buyer of another organiser) needs an explicit opt-in for this organiser;</li>
 * <li>a withdrawal always wins.</li>
 * </ul>
 */
public final class ConsentRules {
	public static final String WORDING_ORGANISER = "Yes, %s may WhatsApp me about their future events. I can reply STOP at any time.";
	public static final String WORDING_AZANTIX = "Yes, Azantix may WhatsApp me about events from other organisers near me. I can reply STOP at any time.";

	private ConsentRules() {}

	/** @param consent "granted", "withdrawn" or null when never asked */
	public static boolean mayMessage(String consent, boolean pastCustomer) {
		if ("withdrawn".equals(consent)) return false;
		if ("granted".equals(consent)) return true;
		return pastCustomer;
	}

	public static String status(boolean granted) {
		return granted ? "granted" : "withdrawn";
	}

	public static String source(String s) {
		return switch (s == null ? "" : s) {
			case "checkout", "follow", "settings", "stop_reply" -> s;
			default -> "settings";
		};
	}
}

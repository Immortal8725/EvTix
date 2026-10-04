package za.vula.api.campus;

/** WhatsApp is an opt-in confirmation or digest. It is never a blast of nearby events. */
public final class WhatsAppPolicy {
	private WhatsAppPolicy() {}

	public static boolean bookingConfirmation(boolean optIn) {
		return optIn;
	}

	public static boolean digest(boolean optIn) {
		return optIn;
	}

	public static boolean nearbyBlast() {
		return false;
	}
}

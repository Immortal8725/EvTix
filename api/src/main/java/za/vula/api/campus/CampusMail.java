package za.vula.api.campus;

import za.vula.api.security.OtpPolicy;

/** Stored campus-mail text. It never contains the code. */
public final class CampusMail {
	private CampusMail() {}

	public static String notice() {
		return "A campus code was sent to your university email. It expires in 5 minutes. If the message is quarantined, ask for a resend.";
	}

	public static String notConfigured() {
		return "Campus mail is not configured. You can resend when mail is available.";
	}

	public static void assertNotLogged(String message, String code) {
		OtpPolicy.assertNotLogged(message, code);
	}
}

package za.vula.api.security;

import java.util.List;
import java.util.function.Predicate;
import za.vula.api.config.StartupGuard;

/**
 * Decides how a sign-in code is delivered, and runs the SMS-first, WhatsApp-backup order.
 * Pure logic so it can be tested without Twilio.
 */
public final class OtpDelivery {
	private OtpDelivery() {}

	public enum Mode {
		/** Demo/dev server: fixed code 123456, Twilio is never called. */
		DEMO,
		/** Twilio Verify creates, sends and checks the code (SMS first, then WhatsApp). */
		VERIFY,
		/** We create the code and send it as a WhatsApp message. */
		MESSAGES,
		/** Nothing configured: the code is not delivered anywhere. */
		WITHHELD
	}

	/** Stored instead of a hash when Twilio Verify owns the code; never matches a real code. */
	public static final String VERIFY_MARKER = "twilio-verify";

	public static Mode mode(String env, boolean demo, boolean twilioLive, String verifySid) {
		if (demo && !StartupGuard.isProduction(env)) {
			return Mode.DEMO;
		}
		if (twilioLive && verifySid != null && !verifySid.isBlank()) {
			return Mode.VERIFY;
		}
		return twilioLive ? Mode.MESSAGES : Mode.WITHHELD;
	}

	/** Verify channels in the order we try them: SMS first, WhatsApp as the backup. */
	public static final List<String> CHANNELS = List.of("sms", "whatsapp");

	/** Tries each channel in order and returns the first that Twilio accepted, or null if none did. */
	public static String sendInOrder(Predicate<String> sendOn) {
		for (String channel : CHANNELS) {
			try {
				if (sendOn.test(channel)) {
					return channel;
				}
			} catch (RuntimeException e) {
				// try the next channel
			}
		}
		return null;
	}
}

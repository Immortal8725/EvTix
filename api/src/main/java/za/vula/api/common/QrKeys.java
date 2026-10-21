package za.vula.api.common;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HexFormat;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Per-event QR signing keys.
 *
 * <p>The master secret (QR_HMAC_SECRET) never leaves the server. Every event gets its own key,
 * derived with HKDF-SHA256 (RFC 5869): salt {@value #SALT}, info {@code "event:" + eventId}, 32 bytes.
 * Ticket QR codes are signed with that event key, and a gate's offline cache only ever receives the
 * key for its own event, so a stolen scanner cannot forge tickets for any other event.
 *
 * <p>The Go scan service (scan/qrkeys.go) implements the same derivation; both test suites pin the
 * same test vector so the two can never drift apart.
 */
public final class QrKeys {
	public static final String SALT = "azantix-qr-v2";
	public static final String PREFIX = "VULA2.";
	public static final String LEGACY_PREFIX = "VULA1.";
	/** Rotating code: {@code VULA3.<ticketId>|<eventId>|<step>.<sig>}, a new code every {@value #STEP_SECONDS}s. */
	public static final String ROTATING_PREFIX = "VULA3.";
	public static final int STEP_SECONDS = 30;
	/** Steps either side of "now" that still scan (clock drift on cheap phones); about a minute each way. */
	public static final int SKEW_STEPS = 2;
	public static final int SIG_HEX = 32;

	private QrKeys() {}

	/** HKDF-SHA256(master, salt, "event:" + eventId), hex-encoded. Used as the HMAC key for that event. */
	public static String eventKey(String master, String eventId) {
		if (master == null || master.isEmpty()) {
			throw new IllegalStateException("QR_HMAC_SECRET is not set");
		}
		if (eventId == null || eventId.isBlank()) {
			throw new IllegalArgumentException("eventId is required");
		}
		byte[] prk = hmac(SALT.getBytes(StandardCharsets.UTF_8), master.getBytes(StandardCharsets.UTF_8));
		byte[] info = ("event:" + eventId.toLowerCase()).getBytes(StandardCharsets.UTF_8);
		byte[] t1in = new byte[info.length + 1];
		System.arraycopy(info, 0, t1in, 0, info.length);
		t1in[info.length] = 0x01;
		// L = 32 = one SHA-256 block, so OKM = T(1).
		return HexFormat.of().formatHex(hmac(prk, t1in));
	}

	public static String eventKey(String master, UUID eventId) {
		return eventKey(master, eventId.toString());
	}

	public static String data(String ticketId, String eventId, String seed, int window) {
		return ticketId + "|" + eventId + "|" + seed + "|" + window;
	}

	/** A VULA2 ticket QR, signed with the event's derived key. */
	public static String payload(String master, String ticketId, String eventId, String seed, int window) {
		String data = data(ticketId, eventId, seed, window);
		return PREFIX + data + "." + Util.hmacSha256(eventKey(master, eventId), data);
	}

	/** Checks a VULA2 signature for the ticket's real event (never the event id the QR claims). */
	public static boolean verifyEvent(String master, UUID realEventId, String data, String sig) {
		return Util.timingSafeEq(Util.hmacSha256(eventKey(master, realEventId), data), sig == null ? null : sig.toLowerCase());
	}

	/**
	 * Legacy VULA1 codes were signed with the master secret itself. They are accepted only until
	 * {@code legacyUntil} (QR_LEGACY_ACCEPT_UNTIL, ISO-8601). Blank means never.
	 */
	public static boolean legacyAccepted(String legacyUntil, Instant now) {
		if (legacyUntil == null || legacyUntil.isBlank()) {
			return false;
		}
		try {
			return now.isBefore(Instant.parse(legacyUntil.trim()));
		} catch (Exception e) {
			return false;
		}
	}

	public static boolean verifyLegacy(String master, String data, String sig) {
		return Util.timingSafeEq(Util.hmacSha256(master, data), sig == null ? null : sig.toLowerCase());
	}

	/**
	 * Per-ticket rotating secret: HMAC-SHA256(eventKey, "ticket:" + ticketId + "|" + seed), hex. The buyer's phone
	 * gets only this (never the event key), so it can draw fresh codes offline. A transfer or resale changes the
	 * seed, so the old phone's secret stops working everywhere, including on offline gates.
	 */
	public static String ticketKey(String master, String eventId, String ticketId, String seed) {
		return ticketKeyFromEventKey(eventKey(master, eventId), ticketId, seed);
	}

	public static String ticketKeyFromEventKey(String eventKey, String ticketId, String seed) {
		return Util.hmacSha256(eventKey, "ticket:" + ticketId.toLowerCase() + "|" + seed);
	}

	public static long step(Instant now) {
		return Math.floorDiv(now.getEpochSecond(), STEP_SECONDS);
	}

	public static String rotatingData(String ticketId, String eventId, long step) {
		return ticketId.toLowerCase() + "|" + eventId.toLowerCase() + "|" + step;
	}

	public static String rotatingSig(String ticketKey, String data) {
		return Util.hmacSha256(ticketKey, data).substring(0, SIG_HEX);
	}

	public static String rotatingPayload(String ticketKey, String ticketId, String eventId, long step) {
		String data = rotatingData(ticketId, eventId, step);
		return ROTATING_PREFIX + data + "." + rotatingSig(ticketKey, data);
	}

	/** True when {@code step} is within {@link #SKEW_STEPS} of now and the signature matches the ticket's live seed. */
	public static boolean verifyRotating(String master, UUID realEventId, UUID ticketId, String liveSeed, long step, String sig,
			Instant now) {
		if (Math.abs(step - step(now)) > SKEW_STEPS || sig == null) return false;
		String key = ticketKey(master, realEventId.toString(), ticketId.toString(), liveSeed);
		return Util.timingSafeEq(rotatingSig(key, rotatingData(ticketId.toString(), realEventId.toString(), step)), sig.toLowerCase());
	}

	private static byte[] hmac(byte[] key, byte[] data) {
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(new SecretKeySpec(key, "HmacSHA256"));
			return mac.doFinal(data);
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}
}

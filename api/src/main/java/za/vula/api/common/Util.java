package za.vula.api.common;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.Locale;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public final class Util {
	private static final Pattern SA_PHONE = Pattern.compile("^0[6-8][0-9]{8}$");
	private static final SecureRandom RAND = new SecureRandom();
	private static final String REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

	private Util() {}

	/** "082 *** 1111" style, for messages that should not show a full number. */
	public static String maskPhone(String phone) {
		if (phone == null || phone.length() < 7) return "***";
		return phone.substring(0, 3) + " *** " + phone.substring(phone.length() - 4);
	}

	public static String normalizePhone(String raw) {
		if (raw == null) {
			throw ApiException.bad("Phone number is required");
		}
		String digits = raw.replaceAll("[^0-9]", "");
		if (digits.startsWith("27") && digits.length() == 11) {
			digits = "0" + digits.substring(2);
		}
		if (digits.startsWith("0027")) {
			digits = "0" + digits.substring(4);
		}
		if (!SA_PHONE.matcher(digits).matches()) {
			throw ApiException.bad("Enter a valid SA mobile number like 0821234567");
		}
		return digits;
	}

	public static String bookingRef() {
		StringBuilder sb = new StringBuilder("VLA");
		for (int i = 0; i < 6; i++) {
			sb.append(REF_ALPHABET.charAt(RAND.nextInt(REF_ALPHABET.length())));
		}
		return sb.toString();
	}

	public static String randomHex(int bytes) {
		byte[] buf = new byte[bytes];
		RAND.nextBytes(buf);
		return HexFormat.of().formatHex(buf);
	}

	public static String sha256(String value) {
		try {
			MessageDigest md = MessageDigest.getInstance("SHA-256");
			return HexFormat.of().formatHex(md.digest(value.getBytes(StandardCharsets.UTF_8)));
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	public static int qrWindow(OffsetDateTime when, int windowHours) {
		int hour = when.withOffsetSameInstant(ZoneOffset.UTC).getHour();
		return hour / Math.max(windowHours, 1);
	}

	public static String hmacSha256(String secret, String data) {
		return hmac("HmacSHA256", secret, data);
	}

	public static String hmacSha512(String secret, String data) {
		return hmac("HmacSHA512", secret, data);
	}

	public static boolean timingSafeEq(String a, String b) {
		if (a == null || b == null) {
			return false;
		}
		return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
	}

	private static String hmac(String alg, String secret, String data) {
		try {
			Mac mac = Mac.getInstance(alg);
			mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), alg));
			return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	/**
	 * Ticket QR for one window. {@code masterSecret} is QR_HMAC_SECRET; the code is signed with the
	 * per-event key derived from it (VULA2), never with the master secret itself.
	 */
	public static String qrPayload(String ticketId, String eventId, String seed, int window, String masterSecret) {
		return QrKeys.payload(masterSecret, ticketId, eventId, seed, window);
	}

	public static BigDecimal money(BigDecimal value) {
		return value.setScale(2, RoundingMode.HALF_UP);
	}

	public static BigDecimal platformFee(BigDecimal subtotal, int ticketCount, BigDecimal pct, BigDecimal fixed) {
		BigDecimal percent = subtotal.multiply(pct);
		BigDecimal flat = fixed.multiply(BigDecimal.valueOf(ticketCount));
		return money(percent.add(flat));
	}

	public static BigDecimal platformFeeCoveringWhatsapp(BigDecimal subtotal, int ticketCount, BigDecimal pct,
			BigDecimal fixed, BigDecimal whatsappCost) {
		BigDecimal fee = platformFee(subtotal, ticketCount, pct, fixed);
		BigDecimal comms = whatsappCost == null ? new BigDecimal("0.14") : whatsappCost;
		if (fee.compareTo(comms) < 0) {
			return money(comms);
		}
		return fee;
	}

	public static String e164(String saPhone) {
		String n = normalizePhone(saPhone);
		return "+27" + n.substring(1);
	}

	public static String slugify(String title) {
		String base = title.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
		return base + "-" + randomHex(2);
	}
}

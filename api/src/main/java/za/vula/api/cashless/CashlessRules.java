package za.vula.api.cashless;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;

/** Pure rules for cashless wallets. All money is in cents. */
public final class CashlessRules {
	public static final long MIN_TOPUP = 1_000; // R10
	public static final long MAX_TOPUP = 200_000; // R2 000 per top-up
	public static final long MAX_BALANCE = 500_000; // R5 000 cap per wallet
	public static final long OFFLINE_CHARGE_LIMIT = 30_000; // R300 per charge while the POS is offline
	public static final long OFFLINE_TOTAL_LIMIT = 100_000; // R1 000 offline spend per wallet before a sync

	private CashlessRules() {}

	public static String topupProblem(long amount, long balance) {
		if (amount < MIN_TOPUP) return "Top up at least R10";
		if (amount > MAX_TOPUP) return "Top up at most R2 000 at a time";
		if (balance + amount > MAX_BALANCE) return "A wallet can hold at most R5 000";
		return null;
	}

	/** Problem with a POS charge, or null when it may go through. */
	public static String chargeProblem(long amount, long balance, boolean offline, long offlineSpentSinceSync) {
		if (amount <= 0) return "Amount must be more than R0";
		if (amount > balance) return "Not enough balance";
		if (offline && amount > OFFLINE_CHARGE_LIMIT) return "Offline charges are limited to R300";
		if (offline && offlineSpentSinceSync + amount > OFFLINE_TOTAL_LIMIT) return "Offline limit reached; sync the till";
		return null;
	}

	/** Unused balance refunded after the event; nothing to refund under R1. */
	public static long refundable(long balance) {
		return balance >= 100 ? balance : 0;
	}

	public static String hashTag(String uid) {
		if (uid == null || uid.isBlank()) throw new IllegalArgumentException("Tag ID is missing");
		String clean = uid.replaceAll("[^0-9A-Fa-f]", "").toUpperCase();
		if (clean.length() < 8) throw new IllegalArgumentException("Tag ID is too short");
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(clean.getBytes(StandardCharsets.UTF_8)));
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	public static long cents(Object rand) {
		try {
			return new java.math.BigDecimal(String.valueOf(rand)).movePointRight(2).longValueExact();
		} catch (Exception e) {
			throw new IllegalArgumentException("Enter an amount in rand, e.g. 50.00");
		}
	}
}

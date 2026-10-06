package za.vula.api.common;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.Locale;
import java.util.Map;

public final class PhaseMath {
	private static final BigDecimal HUNDRED = new BigDecimal("100");
	public static final Map<String, BigDecimal> FX = Map.of(
			"ZAR", BigDecimal.ONE,
			"NGN", new BigDecimal("85.00"),
			"KES", new BigDecimal("7.50"),
			"USD", new BigDecimal("0.055"));

	private PhaseMath() {}

	public static BigDecimal rightsLevy(boolean musicEvent, BigDecimal subtotal) {
		if (!musicEvent || subtotal == null) {
			return Util.money(BigDecimal.ZERO);
		}
		return Util.money(subtotal.multiply(new BigDecimal("0.04")));
	}

	public static BigDecimal suggestedPrice(BigDecimal face, int sold, int total, long daysOut) {
		if (face == null || total <= 0) {
			return face;
		}
		BigDecimal pct = new BigDecimal(sold).multiply(HUNDRED).divide(new BigDecimal(total), 4, RoundingMode.HALF_UP);
		BigDecimal mult = BigDecimal.ONE;
		if (pct.compareTo(new BigDecimal("80")) >= 0 && daysOut <= 7) {
			mult = new BigDecimal("1.15");
		} else if (pct.compareTo(new BigDecimal("50")) >= 0 && daysOut <= 14) {
			mult = new BigDecimal("1.08");
		} else if (pct.compareTo(new BigDecimal("20")) < 0 && daysOut >= 21) {
			mult = new BigDecimal("0.90");
		}
		return Util.money(face.multiply(mult));
	}

	public static Map<String, Object> cpaRefund(BigDecimal paid, OffsetDateTime eventStart, OffsetDateTime now) {
		long hours = Duration.between(now, eventStart).toHours();
		BigDecimal cash;
		BigDecimal credit;
		String band;
		if (hours >= 48) {
			cash = paid;
			credit = BigDecimal.ZERO;
			band = "full_cash";
		} else if (hours >= 24) {
			cash = Util.money(paid.multiply(new BigDecimal("0.50")));
			credit = paid.subtract(cash);
			band = "half_credit";
		} else if (hours > 0) {
			cash = BigDecimal.ZERO;
			credit = paid;
			band = "credit_only";
		} else {
			cash = BigDecimal.ZERO;
			credit = BigDecimal.ZERO;
			band = "too_late";
		}
		return Map.of("band", band, "hoursToDoors", hours, "cash", Util.money(cash), "credit", Util.money(credit),
				"policy", "CPA sliding scale: full cash 48h+ before doors, 50/50 inside 48h, Azantix credit inside 24h, none after start.");
	}

	public static boolean acZa(String email) {
		if (email == null) return false;
		return email.toLowerCase(Locale.ROOT).endsWith(".ac.za");
	}

	public static String nfcUid(String bookingRef) {
		return "NFC-" + bookingRef;
	}

	public static BigDecimal toCurrency(BigDecimal zar, String currency) {
		BigDecimal rate = FX.getOrDefault(currency == null ? "ZAR" : currency.toUpperCase(Locale.ROOT), BigDecimal.ONE);
		return Util.money(zar.multiply(rate));
	}
}

package za.vula.api.common;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class GrowthMath {
	private GrowthMath() {}

	public static BigDecimal discount(String type, BigDecimal value, BigDecimal subtotal) {
		if (subtotal == null || value == null) {
			return Util.money(BigDecimal.ZERO);
		}
		if ("percent".equalsIgnoreCase(type)) {
			return Util.money(subtotal.multiply(value).divide(new BigDecimal("100"), 4, RoundingMode.HALF_UP));
		}
		return Util.money(value.min(subtotal));
	}

	public static BigDecimal maxAsk(BigDecimal face, BigDecimal cap) {
		return Util.money(face.multiply(cap));
	}

	public static String referralCode(String firstName, String phone) {
		String name = firstName == null || firstName.isBlank() ? "VULA" : firstName.replaceAll("[^A-Za-z]", "");
		if (name.length() < 2) {
			name = "VULA";
		}
		name = name.toUpperCase();
		if (name.length() > 8) {
			name = name.substring(0, 8);
		}
		String tail = phone == null || phone.length() < 4 ? Util.randomHex(2).toUpperCase() : phone.substring(phone.length() - 4);
		return name + tail;
	}
}

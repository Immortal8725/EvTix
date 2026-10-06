package za.vula.api.common;

import java.math.BigDecimal;

/** A gift link is one-time, and the price still has to sit inside the resale cap. */
public final class TransferRules {
	private TransferRules() {}

	public static void assertWithinCap(BigDecimal price, BigDecimal cap) {
		BigDecimal ask = price == null ? BigDecimal.ZERO : price;
		if (ask.signum() < 0) {
			throw ApiException.bad("A ticket gift cannot have a negative price");
		}
		if (cap != null && ask.compareTo(cap) > 0) {
			throw ApiException.bad("Asking price cannot exceed " + cap + " (10% above face, anti-scalp)");
		}
	}

	public static boolean claimable(String status) {
		return "open".equals(status);
	}
}

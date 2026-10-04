package za.vula.api.campus;

import java.math.BigDecimal;

/** A zero total is claimed. It is not sent through a payment rail. */
public final class OrderTotals {
	private OrderTotals() {}

	public static boolean claim(BigDecimal total) {
		return total != null && total.signum() == 0;
	}

	public static BigDecimal fee(BigDecimal subtotal, boolean absorbed) {
		if (absorbed || subtotal == null || subtotal.signum() == 0) {
			return BigDecimal.ZERO.setScale(2);
		}
		return null;
	}
}

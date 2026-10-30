package za.vula.api.pricing;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** Demand pricing driven by sales speed, always inside the organiser's floor and ceiling. */
public final class PricingRules {
	/** Largest move per recalculation (10%), so buyers never see wild jumps. */
	static final BigDecimal MAX_STEP = new BigDecimal("0.10");

	private PricingRules() {}

	public static String configProblem(BigDecimal base, BigDecimal min, BigDecimal max) {
		if (base == null || base.signum() <= 0) return "Dynamic pricing needs a paid ticket";
		if (min == null || max == null) return "Set a minimum and a maximum price";
		if (min.signum() <= 0) return "Minimum must be more than R0";
		if (min.compareTo(base) > 0 || max.compareTo(base) < 0) return "Minimum must be at or below the price and maximum at or above it";
		if (max.compareTo(base.multiply(new BigDecimal("2"))) > 0) return "Maximum can be at most double the price";
		return null;
	}

	/**
	 * @param soldLast24h tickets sold in the past 24 hours
	 * @param remaining tickets still for sale
	 * @param daysLeft days until sales end (at least a fraction)
	 */
	public static BigDecimal next(BigDecimal base, BigDecimal current, BigDecimal min, BigDecimal max, int soldLast24h, int remaining,
			double daysLeft) {
		if (remaining <= 0) return current;
		double needed = remaining / Math.max(daysLeft, 0.25); // tickets a day to sell out exactly on time
		double ratio = soldLast24h / Math.max(needed, 0.01);
		// Selling twice as fast as needed => +25% target; selling at half pace => about -12%.
		double factor = 1 + 0.25 * Math.max(-0.5, Math.min(1.0, ratio - 1));
		BigDecimal target = base.multiply(BigDecimal.valueOf(factor));
		BigDecimal lo = current.multiply(BigDecimal.ONE.subtract(MAX_STEP));
		BigDecimal hi = current.multiply(BigDecimal.ONE.add(MAX_STEP));
		target = target.max(lo).min(hi);
		target = roundToFive(target);
		return target.max(min).min(max).setScale(2, RoundingMode.HALF_UP);
	}

	static BigDecimal roundToFive(BigDecimal v) {
		return v.divide(new BigDecimal("5"), 0, RoundingMode.HALF_UP).multiply(new BigDecimal("5"));
	}

	/** Plain words for buyers next to the price. */
	public static String label(BigDecimal base, BigDecimal now) {
		int c = now.compareTo(base);
		if (c > 0) return "Price up with demand (was R" + base.setScale(0, RoundingMode.HALF_UP) + ")";
		if (c < 0) return "Price down for now (usually R" + base.setScale(0, RoundingMode.HALF_UP) + ")";
		return "Standard price";
	}
}

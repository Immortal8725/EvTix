package za.vula.api.alerts;

import java.util.List;

/**
 * Simple run-rate sell-out forecast. Uses the last 7 days of daily sales; the range is an 80% band on the mean daily rate
 * (mean ± 1.28 × standard error). Honest about uncertainty: under 3 days of sales it says it's too early.
 */
public final class ForecastRules {
	private ForecastRules() {}

	public record Forecast(boolean enoughData, double ratePerDay, double rateLow, double rateHigh, Double daysToSellOut,
			Double daysLow, Double daysHigh, int projectedSoldPct, boolean sellsOutBeforeEvent, String summary) {}

	public static Forecast of(List<Integer> dailySales, int sold, int capacity, double daysLeft) {
		int remaining = Math.max(0, capacity - sold);
		if (capacity <= 0) return new Forecast(false, 0, 0, 0, null, null, null, 0, false, "No tickets on sale");
		if (remaining == 0) return new Forecast(true, 0, 0, 0, 0.0, 0.0, 0.0, 100, true, "Sold out");
		List<Integer> recent = dailySales.subList(Math.max(0, dailySales.size() - 7), dailySales.size());
		if (recent.size() < 3) {
			return new Forecast(false, 0, 0, 0, null, null, null, pct(sold, capacity), false, "Too early to forecast: needs 3 days of sales");
		}
		double mean = recent.stream().mapToInt(Integer::intValue).average().orElse(0);
		double var = recent.stream().mapToDouble(v -> (v - mean) * (v - mean)).sum() / Math.max(1, recent.size() - 1);
		double se = Math.sqrt(var / recent.size());
		double lo = Math.max(0, mean - 1.28 * se);
		double hi = mean + 1.28 * se;
		Double days = mean > 0 ? remaining / mean : null;
		Double dLow = hi > 0 ? remaining / hi : null; // fastest case
		Double dHigh = lo > 0 ? remaining / lo : null; // slowest case (null = may never sell out)
		int projected = Math.min(100, pct(sold + (int) Math.round(mean * Math.max(0, daysLeft)), capacity));
		boolean sellsOut = days != null && days <= daysLeft;
		String summary;
		if (sellsOut) {
			summary = "On track to sell out in about " + round(days) + " days (" + (dLow == null ? "?" : round(dLow)) + "–"
					+ (dHigh == null ? "more" : String.valueOf(round(dHigh))) + " days)";
		} else {
			summary = "At this pace about " + projected + "% will be sold by the event";
		}
		return new Forecast(true, mean, lo, hi, days, dLow, dHigh, projected, sellsOut, summary);
	}

	static int pct(int a, int b) {
		return b <= 0 ? 0 : (int) Math.round(100.0 * a / b);
	}

	static long round(double d) {
		return Math.round(Math.ceil(d));
	}
}

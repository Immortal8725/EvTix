package za.vula.api.alerts;

import java.util.ArrayList;
import java.util.List;

public final class AlertRules {
	public static final int[] MILESTONES = {25, 50, 75, 90, 100};

	private AlertRules() {}

	/** Highest milestone reached, or 0. The caller sends it only once (unique key). */
	public static int milestone(int sold, int capacity) {
		int pct = ForecastRules.pct(sold, capacity);
		int hit = 0;
		for (int m : MILESTONES) if (pct >= m) hit = m;
		return hit;
	}

	/** Warn when there are 3–21 days left and the forecast lands under 60% sold. */
	public static boolean slowSales(ForecastRules.Forecast f, double daysLeft) {
		return f.enoughData() && !f.sellsOutBeforeEvent() && daysLeft >= 3 && daysLeft <= 21 && f.projectedSoldPct() < 60;
	}

	/**
	 * Gate queue spike: scans in the last 5 minutes are at least double the average 5-minute rate over the past hour, with at
	 * least 40 scans, or more than 10 rejected scans in 5 minutes (often a queue forming at a problem gate).
	 */
	public static boolean queueSpike(int last5, int lastHour, int rejectedLast5) {
		double avg5 = lastHour / 12.0;
		return (last5 >= 40 && last5 >= 2 * Math.max(avg5, 1)) || rejectedLast5 > 10;
	}

	public static List<String> lines(String eventTitle, int milestone, boolean slow, boolean queue, String forecast, String gate) {
		List<String> out = new ArrayList<>();
		if (milestone == 100) out.add("🎉 " + eventTitle + " is sold out!");
		else if (milestone > 0) out.add("📈 " + eventTitle + " is " + milestone + "% sold. " + forecast + ".");
		if (slow) out.add("⚠️ Sales for " + eventTitle + " are slow. " + forecast + ". Try a campaign or a Featured spot.");
		if (queue) out.add("🚪 Queue building at " + (gate == null ? "the gate" : gate) + " for " + eventTitle + ". Open another lane.");
		return out;
	}
}

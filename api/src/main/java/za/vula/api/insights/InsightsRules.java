package za.vula.api.insights;

import java.time.Duration;
import java.time.OffsetDateTime;

/** Pure rules for live reports, kept free of Spring so they are easy to test. */
public final class InsightsRules {
	private InsightsRules() {
	}

	public static final int MIN_RETENTION_DAYS = 30;
	public static final int MAX_RETENTION_DAYS = 1825;
	/** A Gate phone is online if it checked in within this many seconds (it syncs every 30 s). */
	public static final int ONLINE_SECONDS = 90;

	/** Scans per minute over a window. */
	public static double ratePerMinute(long scans, int windowMinutes) {
		if (windowMinutes <= 0) {
			return 0;
		}
		return Math.round(scans * 10.0 / windowMinutes) / 10.0;
	}

	/**
	 * Queue warning for a gate: "busy" when scans now run well above the gate's own average, "problem" when one in five
	 * recent scans is rejected (often a wrong-event or fake ticket queue), "quiet" when a gate that was scanning has stopped.
	 */
	public static String queueWarning(double rateNow, double rateAvg, long recentScans, long recentRejects, long scansBefore) {
		if (recentScans >= 5 && recentRejects * 5 >= recentScans) {
			return "problem";
		}
		if (rateNow >= 6 && rateAvg > 0 && rateNow >= rateAvg * 1.5) {
			return "busy";
		}
		if (recentScans == 0 && scansBefore >= 10) {
			return "quiet";
		}
		return null;
	}

	public static double percent(long part, long whole) {
		if (whole <= 0) {
			return 0;
		}
		return Math.round(part * 1000.0 / whole) / 10.0;
	}

	public static boolean online(OffsetDateTime lastSeen, OffsetDateTime now) {
		return lastSeen != null && Duration.between(lastSeen, now).getSeconds() <= ONLINE_SECONDS;
	}

	/** Active time: sum of gaps between scans, where a gap longer than 15 minutes counts as a break. */
	public static long activeMinutes(java.util.List<OffsetDateTime> times) {
		long secs = 0;
		for (int i = 1; i < times.size(); i++) {
			long g = Duration.between(times.get(i - 1), times.get(i)).getSeconds();
			if (g > 0 && g <= 900) {
				secs += g;
			}
		}
		return Math.round(secs / 60.0);
	}

	public static int retention(Object raw) {
		int d;
		try {
			d = Integer.parseInt(String.valueOf(raw).trim());
		} catch (NumberFormatException e) {
			throw za.vula.api.common.ApiException.bad("Retention must be a number of days");
		}
		if (d < MIN_RETENTION_DAYS || d > MAX_RETENTION_DAYS) {
			throw za.vula.api.common.ApiException.bad("Keep data for 30 to 1825 days");
		}
		return d;
	}

	/** CSV cell, quoted, and guarded against spreadsheet formula injection. */
	public static String csv(Object v) {
		String s = v == null ? "" : v.toString();
		if (!s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0) {
			s = "'" + s;
		}
		return "\"" + s.replace("\"", "\"\"") + "\"";
	}

	/** Phone shown in exports with the middle hidden, e.g. 082***4567. */
	public static String maskPhone(String phone) {
		if (phone == null || phone.length() < 7) {
			return phone == null ? "" : "***";
		}
		return phone.substring(0, 3) + "***" + phone.substring(phone.length() - 4);
	}
}

package za.vula.api.ops;

import java.util.ArrayList;
import java.util.List;

/** Early-warning thresholds. "warn" fires at 70% of the limit so someone can act before users notice. */
public final class AlertRules {
	public record Reading(double p95Ms, double errorRate, int poolActive, int poolMax, long queueWaiting, double dbMs) {}

	public record Alert(String kind, String level, double value, double threshold, String message) {}

	public static final double P95_LIMIT_MS = 2000, ERROR_LIMIT = 0.05, POOL_LIMIT = 0.9, DB_LIMIT_MS = 1500;
	public static final long QUEUE_LIMIT = 100_000;
	public static final double WARN = 0.7;

	private AlertRules() {}

	public static List<Alert> check(Reading r) {
		List<Alert> out = new ArrayList<>();
		add(out, "p95_latency", r.p95Ms(), P95_LIMIT_MS, "Checkout p95 is %.0f ms (limit %.0f ms)");
		add(out, "error_rate", r.errorRate(), ERROR_LIMIT, "Server error rate is %.3f (limit %.3f)");
		add(out, "db_pool", r.poolMax() == 0 ? 0 : (double) r.poolActive() / r.poolMax(), POOL_LIMIT,
				"Database pool is %.2f full (limit %.2f). Add instances or use the Supabase pooler");
		add(out, "queue_length", r.queueWaiting(), QUEUE_LIMIT, "%.0f people waiting (planned for %.0f)");
		add(out, "db_latency", r.dbMs(), DB_LIMIT_MS, "Database answers in %.0f ms (limit %.0f ms)");
		return out;
	}

	private static void add(List<Alert> out, String kind, double v, double limit, String fmt) {
		if (v >= limit) out.add(new Alert(kind, "critical", v, limit, String.format(fmt, v, limit)));
		else if (v >= limit * WARN) out.add(new Alert(kind, "warn", v, limit, String.format(fmt, v, limit)));
	}

	/** Don't repeat the same alert more than once every 10 minutes, unless it got worse. */
	public static boolean shouldSend(String lastLevel, long lastSentMs, String level, long nowMs) {
		if (lastLevel == null) return true;
		if ("critical".equals(level) && "warn".equals(lastLevel)) return true;
		return nowMs - lastSentMs >= 10 * 60_000;
	}
}

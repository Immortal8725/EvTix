package za.vula.api.ops;

import com.zaxxer.hikari.HikariDataSource;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import za.vula.api.repo.DropQueueRepo;

/** Every 15 s: take a reading, raise early warnings, and switch read-only mode on or off with database health. */
@Component
public class AlertMonitor {
	private final OpsMetrics metrics;
	private final TrafficFilter traffic;
	private final DataSource ds;
	private final DropQueueRepo queue;
	private final OpsAlerts alerts;
	private final DegradeState degrade;
	private volatile AlertRules.Reading last = new AlertRules.Reading(0, 0, 0, 0, 0, 0);
	private int slowStreak;

	public AlertMonitor(OpsMetrics metrics, TrafficFilter traffic, DataSource ds, DropQueueRepo queue, OpsAlerts alerts, DegradeState degrade) {
		this.metrics = metrics;
		this.traffic = traffic;
		this.ds = ds;
		this.queue = queue;
		this.alerts = alerts;
		this.degrade = degrade;
	}

	double probeDb() {
		long t = System.nanoTime();
		try (var c = ds.getConnection(); var s = c.createStatement()) {
			s.setQueryTimeout(3);
			s.execute("select 1");
			return (System.nanoTime() - t) / 1e6;
		} catch (Exception e) {
			return 10_000;
		}
	}

	@Scheduled(fixedDelay = 15_000, initialDelay = 15_000)
	public void tick() {
		double db = probeDb();
		int active = 0, max = 0;
		if (ds instanceof HikariDataSource h && h.getHikariPoolMXBean() != null) {
			active = h.getHikariPoolMXBean().getActiveConnections();
			max = h.getMaximumPoolSize();
		}
		long waiting = 0;
		if (db < 10_000) {
			try {
				waiting = queue.totalWaiting();
			} catch (RuntimeException ignored) {
			}
		}
		double p95 = 0;
		for (var v : metrics.checkoutTimer().takeSnapshot().percentileValues()) if (v.percentile() == 0.95) p95 = v.value(TimeUnit.MILLISECONDS);
		last = new AlertRules.Reading(p95, traffic.errorRate(), active, max, waiting, db);
		for (AlertRules.Alert a : AlertRules.check(last)) alerts.raise(a.kind(), a.level(), a.value(), a.threshold(), null, a.message());
		// Two slow readings in a row (30 s) switch to read-only; one healthy reading switches back.
		slowStreak = db >= AlertRules.DB_LIMIT_MS ? slowStreak + 1 : 0;
		degrade.auto(DegradeRules.readOnly(slowStreak), "database slow (" + Math.round(db) + " ms)");
	}

	public AlertRules.Reading last() {
		return last;
	}
}

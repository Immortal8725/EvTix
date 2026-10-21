package za.vula.api.ops;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Live ops dashboard numbers for super admins. No personal data. */
@RestController
@RequestMapping("/api/v1/super/ops")
public class OpsController {
	private final OpsMetrics metrics;
	private final SurgeGuard surge;

	public OpsController(OpsMetrics metrics, SurgeGuard surge) {
		this.metrics = metrics;
		this.surge = surge;
	}

	@GetMapping("/metrics")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> metrics() {
		Map<String, Object> m = new LinkedHashMap<>();
		var t = metrics.checkoutTimer();
		m.put("ordersCreated", metrics.total("azantix.orders.created"));
		m.put("checkoutRefused", metrics.total("azantix.checkout.refused"));
		m.put("checkoutMeanMs", Math.round(t.mean(TimeUnit.MILLISECONDS)));
		m.put("checkoutMaxMs", Math.round(t.max(TimeUnit.MILLISECONDS)));
		m.put("queueAutoEnabled", metrics.total("azantix.queue.auto_enabled"));
		Map<String, Integer> hot = new LinkedHashMap<>();
		surge.windows().forEach((id, w) -> {
			int n = w.count(System.currentTimeMillis());
			if (n > 0) hot.put(id.toString(), n);
		});
		m.put("checkoutAttemptsLast10s", hot);
		m.put("surgeThreshold", SurgeGuard.THRESHOLD);
		Runtime r = Runtime.getRuntime();
		m.put("heapUsedMb", (r.totalMemory() - r.freeMemory()) / 1_048_576);
		return m;
	}

	/** Shows up under /actuator/health as "checkout". Goes DOWN if the database takes over 2 seconds to answer. */
	@Component("checkout")
	static class CheckoutHealth implements HealthIndicator {
		private final DataSource ds;

		CheckoutHealth(DataSource ds) {
			this.ds = ds;
		}

		@Override
		public Health health() {
			long start = System.nanoTime();
			try (var c = ds.getConnection(); var s = c.createStatement()) {
				s.setQueryTimeout(2);
				s.execute("select 1");
				long ms = (System.nanoTime() - start) / 1_000_000;
				return (ms > 2000 ? Health.down() : Health.up()).withDetail("dbMs", ms).build();
			} catch (Exception e) {
				return Health.down().withDetail("db", "unreachable").build();
			}
		}
	}
}

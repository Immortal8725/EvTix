package za.vula.api.ops;

import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * For uptime monitors (UptimeRobot, Better Stack and similar): 200 when the API and database answer,
 * 503 when the database does not. No secrets, versions of dependencies or personal data in the body.
 */
@RestController
public class HealthController {
	private static final Instant STARTED = Instant.now();
	private final JdbcTemplate jdbc;

	public HealthController(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	@GetMapping("/health")
	public ResponseEntity<Map<String, Object>> health() {
		Map<String, Object> body = new LinkedHashMap<>();
		boolean db;
		long t0 = System.nanoTime();
		try {
			Integer one = jdbc.queryForObject("SELECT 1", Integer.class);
			db = one != null && one == 1;
		} catch (Exception e) {
			db = false;
		}
		body.put("status", db ? "ok" : "degraded");
		body.put("service", "azantix-api");
		body.put("database", db ? "up" : "down");
		body.put("databaseMs", Duration.ofNanos(System.nanoTime() - t0).toMillis());
		body.put("uptimeSeconds", Duration.between(STARTED, Instant.now()).toSeconds());
		return ResponseEntity.status(db ? 200 : 503).header("Cache-Control", "no-store").body(body);
	}
}

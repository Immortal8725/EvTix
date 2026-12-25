package za.vula.api.admin;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import za.vula.api.domain.User;
import za.vula.api.security.StaffPermission;

/**
 * Executes every Super Admin BI query against a real Postgres migrated by Flyway.
 * The mocked-JDBC unit tests could not catch the production 500
 * ("subquery uses ungrouped column e.city from outer query").
 *
 * Needs a throwaway Postgres: VULA_TEST_DB_URL=jdbc:postgresql://127.0.0.1:55436/vula (user vula). Skipped without it.
 */
@SpringBootTest(properties = {
		"spring.datasource.url=${VULA_TEST_DB_URL}",
		"spring.datasource.username=${VULA_TEST_DB_USER:vula}",
		"spring.datasource.password=${VULA_TEST_DB_PASSWORD:}" })
@ActiveProfiles("dev")
@EnabledIfEnvironmentVariable(named = "VULA_TEST_DB_URL", matches = ".+")
class AdminBiPostgresIntegrationTest {

	@Autowired NamedParameterJdbcTemplate db;
	@Autowired DataSource ds;

	static final List<String> SECTIONS = List.of("kpis", "revenueSeries", "eventsByCity", "eventsByCategory",
			"topOrganisers", "payoutPipeline", "systemHealth", "trending");

	AdminBiService service() {
		AdminService admin = mock(AdminService.class);
		User sup = new User();
		sup.setId(UUID.randomUUID());
		sup.grantRole("super_admin");
		sup.setRole("super_admin");
		when(admin.actor(StaffPermission.LOOKUP)).thenReturn(sup);
		return new AdminBiService(db, ds, admin);
	}

	@Test
	@SuppressWarnings("unchecked")
	void overviewRunsEverySectionOnRealPostgresForEveryRangeAndCity() {
		AdminBiService svc = service();
		for (String range : List.of("7d", "30d", "90d", "all")) {
			for (String city : new String[] {null, "Johannesburg", "Cape Town"}) {
				Map<String, Object> out = assertDoesNotThrow(() -> svc.overview(range, city),
						"overview failed for range=" + range + " city=" + city);
				for (String s : SECTIONS) assertNotNull(out.get(s), s + " missing");
				Map<String, Object> health = (Map<String, Object>) out.get("systemHealth");
				assertEquals(true, health.get("dbReachable"));
				Map<String, Object> trending = (Map<String, Object>) out.get("trending");
				for (String s : List.of("topPosters", "trendingEvents", "trendingVenues", "trendingCities", "topPosts")) {
					assertInstanceOf(List.class, trending.get(s), "trending." + s);
				}
				// No section silently degraded: totals must match direct counts.
				Map<String, Object> kpis = (Map<String, Object>) out.get("kpis");
				if (city == null) {
					assertEquals(db.getJdbcTemplate().queryForObject("SELECT COUNT(*) FROM events", Long.class),
							((Number) kpis.get("totalEvents")).longValue(), "totalEvents");
					assertEquals(db.getJdbcTemplate().queryForObject("SELECT COUNT(*) FROM users", Long.class),
							((Number) kpis.get("totalUsers")).longValue(), "totalUsers");
				}
				assertNoSensitiveFields(out);
			}
		}
	}

	@Test
	@SuppressWarnings("unchecked")
	void eventsByCityAndCategoryReturnLiveAggregates() {
		Map<String, Object> out = service().overview("all", null);
		List<Map<String, Object>> byCity = (List<Map<String, Object>>) out.get("eventsByCity");
		List<Map<String, Object>> byCategory = (List<Map<String, Object>>) out.get("eventsByCategory");
		long events = db.getJdbcTemplate().queryForObject("SELECT COUNT(*) FROM events", Long.class);
		if (events > 0) {
			assertFalse(byCity.isEmpty(), "eventsByCity should not be empty when events exist");
			assertFalse(byCategory.isEmpty(), "eventsByCategory should not be empty when events exist");
		}
		long cityEvents = byCity.stream().mapToLong(r -> ((Number) r.get("eventsCount")).longValue()).sum();
		assertEquals(events, cityEvents, "eventsByCity should account for every event");
		long sold = db.getJdbcTemplate().queryForObject(
				"SELECT COUNT(*) FROM tickets t JOIN events e ON e.id = t.event_id WHERE t.status IN ('valid','used')", Long.class);
		long cityTickets = byCity.stream().mapToLong(r -> ((Number) r.get("ticketsSold")).longValue()).sum();
		assertEquals(sold, cityTickets, "eventsByCity ticket totals should match sold tickets");
	}

	@Test
	void csvExportsRunOnRealPostgres() {
		AdminBiService svc = service();
		for (String dataset : List.of("revenue", "organisers", "payouts", "events")) {
			for (String range : List.of("7d", "30d", "90d", "all")) {
				String csv = assertDoesNotThrow(() -> svc.exportCsv(dataset, range, null), dataset + " " + range);
				assertFalse(csv.isBlank(), dataset + " header missing");
				assertFalse(csv.toLowerCase().contains("bank"), "CSV must not expose bank fields");
			}
		}
	}

	static void assertNoSensitiveFields(Object node) {
		if (node instanceof Map<?, ?> m) {
			for (Map.Entry<?, ?> e : m.entrySet()) {
				String k = String.valueOf(e.getKey()).toLowerCase();
				assertFalse(k.contains("bank") || k.contains("phone") || k.contains("email") || k.contains("password"),
						"sensitive field exposed: " + k);
				assertNoSensitiveFields(e.getValue());
			}
		} else if (node instanceof List<?> l) {
			for (Object o : l) assertNoSensitiveFields(o);
		}
	}
}

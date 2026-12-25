package za.vula.api.admin;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.lang.reflect.Method;
import java.sql.Connection;
import java.sql.Statement;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;
import za.vula.api.security.StaffPermission;

class AdminBiServiceTest {

	@Test
	void controllerEnforcesAdminAndSuperAdminRoles() throws Exception {
		Method overview = AdminBiController.class.getMethod("overview", String.class, String.class);
		Method exportCsv = AdminBiController.class.getMethod("exportCsv", String.class, String.class, String.class);
		Method getEmbed = AdminBiController.class.getMethod("getEmbed");
		Method updateEmbed = AdminBiController.class.getMethod("updateEmbed", Map.class);

		assertEquals("hasRole('ADMIN')", overview.getAnnotation(PreAuthorize.class).value());
		assertEquals("hasRole('ADMIN')", exportCsv.getAnnotation(PreAuthorize.class).value());
		assertEquals("hasRole('ADMIN')", getEmbed.getAnnotation(PreAuthorize.class).value());
		assertEquals("hasRole('SUPER_ADMIN')", updateEmbed.getAnnotation(PreAuthorize.class).value());
	}

	@Test
	void nonAdminRejectedByServiceActorGuard() {
		NamedParameterJdbcTemplate db = mock(NamedParameterJdbcTemplate.class);
		DataSource ds = mock(DataSource.class);
		AdminService admin = mock(AdminService.class);
		when(admin.actor(StaffPermission.LOOKUP)).thenThrow(ApiException.forbidden("Admin only"));

		AdminBiService svc = new AdminBiService(db, ds, admin);
		ApiException ex = assertThrows(ApiException.class, () -> svc.overview("30d", null));
		assertEquals(403, ex.getStatus().value());
		verifyNoInteractions(db);
	}

	@Test
	void overviewAggregatesRealSchemaQueriesWithoutBankFields() throws Exception {
		NamedParameterJdbcTemplate db = mock(NamedParameterJdbcTemplate.class);
		DataSource ds = mock(DataSource.class);
		Connection conn = mock(Connection.class);
		Statement stmt = mock(Statement.class);
		when(ds.getConnection()).thenReturn(conn);
		when(conn.createStatement()).thenReturn(stmt);

		AdminService admin = mock(AdminService.class);
		User sup = new User();
		sup.setId(UUID.randomUUID());
		sup.grantRole("super_admin");
		sup.setRole("super_admin");
		when(admin.actor(StaffPermission.LOOKUP)).thenReturn(sup);

		when(db.queryForMap(contains("AS gross_cents"), any(MapSqlParameterSource.class)))
				.thenReturn(Map.of("gross_cents", 250000L, "fee_cents", 12500L))
				.thenReturn(Map.of("gross_cents", 200000L, "fee_cents", 10000L));
		when(db.queryForMap(contains("AS total_events"), any(MapSqlParameterSource.class)))
				.thenReturn(Map.of("total_events", 14L, "published_events", 9L));
		when(db.queryForMap(contains("FROM payouts WHERE status"), anyMap()))
				.thenReturn(Map.of("cnt", 3L, "cents", 95000L));
		when(db.queryForObject(anyString(), any(MapSqlParameterSource.class), eq(Long.class)))
				.thenReturn(42L);
		when(db.queryForObject(anyString(), anyMap(), eq(Long.class)))
				.thenReturn(12L);
		when(db.queryForList(anyString(), any(MapSqlParameterSource.class)))
				.thenReturn(List.of());
		when(db.queryForList(anyString(), any(MapSqlParameterSource.class), eq(String.class)))
				.thenReturn(List.of("https://app.powerbi.com/view?r=abc"));

		AdminBiService svc = new AdminBiService(db, ds, admin);
		Map<String, Object> out = svc.overview("30d", null);

		assertEquals("30d", out.get("range"));
		assertEquals(true, out.get("superAdmin"));
		assertEquals("https://app.powerbi.com/view?r=abc", out.get("powerBiEmbedUrl"));
		@SuppressWarnings("unchecked")
		Map<String, Object> kpis = (Map<String, Object>) out.get("kpis");
		assertEquals(250000L, kpis.get("grossRevenueCents"));
		assertEquals(25.0, kpis.get("grossRevenueDeltaPct"));
		assertEquals(12500L, kpis.get("platformFeesCents"));
		assertEquals(9L, kpis.get("publishedEvents"));
		assertEquals(95000L, kpis.get("pendingPayoutsCents"));

		@SuppressWarnings("unchecked")
		Map<String, Object> health = (Map<String, Object>) out.get("systemHealth");
		assertEquals(true, health.get("dbReachable"));
		assertNotNull(out.get("trending"));
	}

	@Test
	void csvEscapingAndFormulaInjectionProtection() {
		assertEquals("Johannesburg", AdminBiService.escapeCsvCell("Johannesburg"));
		assertEquals("'=CMD|' /C calc'!A0", AdminBiService.escapeCsvCell("=CMD|' /C calc'!A0"));
		assertEquals("'+SUM(A1:A2)", AdminBiService.escapeCsvCell("+SUM(A1:A2)"));
		assertEquals("'-2+3", AdminBiService.escapeCsvCell("-2+3"));
		assertEquals("'@evil", AdminBiService.escapeCsvCell("@evil"));
		assertEquals("\"Sandton, \"\"City\"\"\"", AdminBiService.escapeCsvCell("Sandton, \"City\""));
	}

	@Test
	void powerBiEmbedUrlValidationAllowsOnlyMicrosoftHttpsHosts() {
		assertNull(AdminBiService.validatePowerBiEmbedUrl(""));
		assertNull(AdminBiService.validatePowerBiEmbedUrl(null));
		assertEquals(
				"https://app.powerbi.com/reportEmbed?reportId=123",
				AdminBiService.validatePowerBiEmbedUrl("https://app.powerbi.com/reportEmbed?reportId=123"));
		assertEquals(
				"https://app.fabric.microsoft.com/view?r=xyz",
				AdminBiService.validatePowerBiEmbedUrl("https://app.fabric.microsoft.com/view?r=xyz"));

		assertThrows(ApiException.class, () -> AdminBiService.validatePowerBiEmbedUrl("http://app.powerbi.com/view?r=1"));
		assertThrows(ApiException.class, () -> AdminBiService.validatePowerBiEmbedUrl("https://evil.example.com/view?r=1"));
		assertThrows(ApiException.class, () -> AdminBiService.validatePowerBiEmbedUrl("javascript:alert(1)"));
		assertThrows(ApiException.class, () -> AdminBiService.validatePowerBiEmbedUrl("https://app.powerbi.com/view?r=1 bad"));
	}

	@Test
	void deltaAndRangeHelpers() {
		assertEquals(25.0, AdminBiService.computeDeltaPct(125, 100));
		assertEquals(-50.0, AdminBiService.computeDeltaPct(50, 100));
		assertEquals(100.0, AdminBiService.computeDeltaPct(10, 0));
		assertNull(AdminBiService.computeDeltaPct(0, 0));

		Instant now = Instant.parse("2026-12-25T10:00:00Z");
		assertEquals(Instant.parse("2026-12-18T10:00:00Z"), AdminBiService.rangeStart("7d", now));
		assertNull(AdminBiService.rangeStart("all", now));
		assertThrows(ApiException.class, () -> AdminBiService.normalizeRange("365d"));
	}

	@Test
	@SuppressWarnings("unchecked")
	void overviewDegradesOnlyTheFailingSectionInsteadOfReturning500() {
		NamedParameterJdbcTemplate db = mock(NamedParameterJdbcTemplate.class);
		DataSource ds = mock(DataSource.class);
		AdminService admin = mock(AdminService.class);
		User sup = new User();
		sup.setId(UUID.randomUUID());
		sup.grantRole("super_admin");
		sup.setRole("super_admin");
		when(admin.actor(StaffPermission.LOOKUP)).thenReturn(sup);

		when(db.queryForMap(anyString(), any(MapSqlParameterSource.class)))
				.thenReturn(Map.of("gross_cents", 1000L, "fee_cents", 50L, "total_events", 4L, "published_events", 3L));
		when(db.queryForMap(anyString(), anyMap()))
				.thenReturn(Map.of("cnt", 1L, "cents", 100L));
		when(db.queryForObject(anyString(), any(MapSqlParameterSource.class), eq(Long.class))).thenReturn(2L);
		when(db.queryForObject(anyString(), anyMap(), eq(Long.class))).thenReturn(7L);
		when(db.queryForList(anyString(), any(MapSqlParameterSource.class))).thenReturn(List.of());
		// Simulate the production failure in eventsByCity only.
		when(db.queryForList(contains("AS events_count"), any(MapSqlParameterSource.class)))
				.thenThrow(new org.springframework.jdbc.BadSqlGrammarException("eventsByCity", "SELECT",
						new java.sql.SQLException("ERROR: subquery uses ungrouped column \"e.city\" from outer query")));
		when(db.queryForList(anyString(), any(MapSqlParameterSource.class), eq(String.class))).thenReturn(List.of());

		AdminBiService svc = new AdminBiService(db, ds, admin);
		Map<String, Object> out = assertDoesNotThrow(() -> svc.overview("30d", null));
		assertEquals(List.of(), out.get("eventsByCity"));
		Map<String, Object> kpis = (Map<String, Object>) out.get("kpis");
		assertEquals(1000L, kpis.get("grossRevenueCents"));
		assertEquals(3L, kpis.get("publishedEvents"));
		assertNotNull(out.get("trending"));
		assertNotNull(out.get("systemHealth"));
	}
}

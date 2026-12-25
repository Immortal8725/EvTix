package za.vula.api.admin;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.sql.Connection;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.StaffPermission;

/**
 * Super Admin Power BI-style analytics service for Azantix.
 * Queries live PostgreSQL tables with server-side admin role checks.
 * Never exposes organiser bank fields, secrets, or personal contact details.
 */
@Service
public class AdminBiService {
	public static final String POWERBI_SETTING_KEY = "powerbi_embed_url";
	static final Set<String> ALLOWED_POWERBI_HOSTS = Set.of("app.powerbi.com", "app.fabric.microsoft.com");
	static final Set<String> VALID_RANGES = Set.of("7d", "30d", "90d", "all");
	static final Set<String> VALID_DATASETS = Set.of("revenue", "organisers", "payouts", "events");

	private final NamedParameterJdbcTemplate db;
	private final DataSource dataSource;
	private final AdminService admin;
	private static final Logger log = LoggerFactory.getLogger(AdminBiService.class);

	public AdminBiService(NamedParameterJdbcTemplate db, DataSource dataSource, AdminService admin) {
		this.db = db;
		this.dataSource = dataSource;
		this.admin = admin;
	}

	public Map<String, Object> overview(String rangeParam, String cityParam) {
		User me = admin.actor(StaffPermission.LOOKUP);
		String range = normalizeRange(rangeParam);
		String city = normalizeCity(cityParam);
		Instant now = Instant.now();
		Instant from = rangeStart(range, now);
		Instant prevFrom = previousRangeStart(range, now);

		Map<String, Object> out = new LinkedHashMap<>();
		out.put("range", range);
		out.put("city", city);
		out.put("superAdmin", AccessPolicy.isSuperAdmin(me.getRole()));
		out.put("generatedAtUtc", now.toString());

		// Each section is isolated: an unexpected failure in one query is logged and that
		// section degrades to zeros/empty instead of failing the whole /admin dashboard with a 500.
		out.put("kpis", section("kpis", () -> buildKpis(range, from, prevFrom, now, city), emptyKpis()));
		out.put("revenueSeries", section("revenueSeries", () -> buildRevenueSeries(range, from, city), List.of()));
		out.put("eventsByCity", section("eventsByCity", () -> buildEventsByCity(from), List.of()));
		out.put("eventsByCategory", section("eventsByCategory", () -> buildEventsByCategory(from, city), List.of()));
		out.put("topOrganisers", section("topOrganisers", () -> buildTopOrganisers(from, city), List.of()));
		out.put("payoutPipeline", section("payoutPipeline", () -> buildPayoutPipeline(from), List.of()));
		out.put("systemHealth", section("systemHealth", () -> buildSystemHealth(now), emptyHealth(now)));
		out.put("trending", buildTrending(from, city));
		out.put("powerBiEmbedUrl", section("powerBiEmbedUrl", this::getEmbedUrlRaw, null));
		return out;
	}

	public String exportCsv(String datasetParam, String rangeParam, String cityParam) {
		admin.actor(StaffPermission.LOOKUP);
		String dataset = datasetParam == null ? "revenue" : datasetParam.trim().toLowerCase(Locale.ROOT);
		if (!VALID_DATASETS.contains(dataset)) {
			throw ApiException.bad("Unsupported dataset. Choose revenue, organisers, payouts, or events.");
		}
		String range = normalizeRange(rangeParam);
		String city = normalizeCity(cityParam);
		Instant from = rangeStart(range, Instant.now());

		StringBuilder sb = new StringBuilder();
		switch (dataset) {
			case "revenue" -> {
				appendCsvRow(sb, List.of("bucket", "revenue_zar", "revenue_cents", "tickets_sold", "orders_count"));
				for (Map<String, Object> row : buildRevenueSeries(range, from, city)) {
					long cents = longVal(row.get("revenueCents"));
					appendCsvRow(sb, List.of(
							strVal(row.get("bucket")),
							centsToZar(cents),
							String.valueOf(cents),
							String.valueOf(longVal(row.get("ticketsSold"))),
							String.valueOf(longVal(row.get("ordersCount")))
					));
				}
			}
			case "organisers" -> {
				appendCsvRow(sb, List.of("organiser_id", "name", "slug", "events_count", "tickets_sold", "gross_revenue_zar", "gross_revenue_cents", "payout_status_summary"));
				for (Map<String, Object> row : buildTopOrganisers(from, city)) {
					long cents = longVal(row.get("grossRevenueCents"));
					appendCsvRow(sb, List.of(
							strVal(row.get("organiserId")),
							strVal(row.get("name")),
							strVal(row.get("slug")),
							String.valueOf(longVal(row.get("eventsCount"))),
							String.valueOf(longVal(row.get("ticketsSold"))),
							centsToZar(cents),
							String.valueOf(cents),
							strVal(row.get("payoutStatusSummary"))
					));
				}
			}
			case "payouts" -> {
				appendCsvRow(sb, List.of("status", "payouts_count", "amount_zar", "amount_cents"));
				for (Map<String, Object> row : buildPayoutPipeline(from)) {
					long cents = longVal(row.get("amountCents"));
					appendCsvRow(sb, List.of(
							strVal(row.get("status")),
							String.valueOf(longVal(row.get("count"))),
							centsToZar(cents),
							String.valueOf(cents)
					));
				}
			}
			case "events" -> {
				appendCsvRow(sb, List.of("event_id", "title", "city", "venue_name", "category", "status", "tickets_sold", "revenue_zar", "revenue_cents"));
				MapSqlParameterSource params = new MapSqlParameterSource();
				StringBuilder where = new StringBuilder("WHERE 1=1");
				if (from != null) {
					where.append(" AND e.created_at >= :from");
					params.addValue("from", Timestamp.from(from));
				}
				if (city != null) {
					where.append(" AND LOWER(e.city) = LOWER(:city)");
					params.addValue("city", city);
				}
				List<Map<String, Object>> rows = db.queryForList(
						"SELECT e.id, e.title, e.city, e.venue_name, e.category, e.status, "
								+ "COALESCE((SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status IN ('valid','used')), 0) AS tickets_sold, "
								+ "COALESCE((SELECT ROUND(SUM(o.total) * 100) FROM orders o WHERE o.event_id = e.id AND o.status IN ('paid','completed')), 0) AS revenue_cents "
								+ "FROM events e " + where + " ORDER BY revenue_cents DESC, tickets_sold DESC, e.created_at DESC LIMIT 500",
						params);
				for (Map<String, Object> row : rows) {
					long cents = longVal(row.get("revenue_cents"));
					appendCsvRow(sb, List.of(
							strVal(row.get("id")),
							strVal(row.get("title")),
							strVal(row.get("city")),
							strVal(row.get("venue_name")),
							strVal(row.get("category")),
							strVal(row.get("status")),
							String.valueOf(longVal(row.get("tickets_sold"))),
							centsToZar(cents),
							String.valueOf(cents)
					));
				}
			}
			default -> throw ApiException.bad("Unsupported dataset");
		}
		return sb.toString();
	}

	public Map<String, Object> getEmbedConfig() {
		User me = admin.actor(StaffPermission.LOOKUP);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("embedUrl", getEmbedUrlRaw());
		out.put("canEdit", AccessPolicy.isSuperAdmin(me.getRole()));
		return out;
	}

	@Transactional
	public Map<String, Object> updateEmbedConfig(String rawUrl) {
		User me = admin.actor(StaffPermission.PLATFORM_SETTINGS);
		String validated = validatePowerBiEmbedUrl(rawUrl);
		if (validated == null) {
			db.update("DELETE FROM platform_settings WHERE key = :k",
					new MapSqlParameterSource("k", POWERBI_SETTING_KEY));
		} else {
			db.update("INSERT INTO platform_settings (key, value, updated_by, updated_at) VALUES (:k, :v, :u, NOW()) "
					+ "ON CONFLICT (key) DO UPDATE SET value = :v, updated_by = :u, updated_at = NOW()",
					new MapSqlParameterSource()
							.addValue("k", POWERBI_SETTING_KEY)
							.addValue("v", validated)
							.addValue("u", me.getId()));
		}
		admin.audit(me, "bi.embed.update", "platform_settings", null,
				Map.of("configured", validated != null));
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("embedUrl", validated);
		out.put("canEdit", true);
		return out;
	}

	// ---------- Overview builders ----------

	private Map<String, Object> buildKpis(String range, Instant from, Instant prevFrom, Instant now, String city) {
		Map<String, Object> curOrd = section("kpis.orders", () -> queryOrderTotals(from, null, city), Map.of());
		long grossRevenueCents = longVal(curOrd.get("gross_cents"));
		long platformFeesCents = longVal(curOrd.get("fee_cents"));
		long ticketsSold = section("kpis.ticketsSold", () -> queryTicketsSold(from, null, city), 0L);
		long newUsers = section("kpis.newUsers", () -> queryNewUsers(from, null), 0L);
		long activeUsers = section("kpis.activeUsers", () -> queryActiveUsers(from, city), 0L);

		Double grossDelta = null;
		Double ticketsDelta = null;
		Double newUsersDelta = null;
		if (!"all".equals(range) && from != null && prevFrom != null) {
			Map<String, Object> prevOrd = section("kpis.previousOrders", () -> queryOrderTotals(prevFrom, from, city), null);
			if (prevOrd != null) grossDelta = computeDeltaPct(grossRevenueCents, longVal(prevOrd.get("gross_cents")));
			Long prevTickets = section("kpis.previousTickets", () -> queryTicketsSold(prevFrom, from, city), null);
			if (prevTickets != null) ticketsDelta = computeDeltaPct(ticketsSold, prevTickets);
			Long prevUsers = section("kpis.previousNewUsers", () -> queryNewUsers(prevFrom, from), null);
			if (prevUsers != null) newUsersDelta = computeDeltaPct(newUsers, prevUsers);
		}

		MapSqlParameterSource evParams = new MapSqlParameterSource();
		final String cityWhere;
		if (city != null) {
			cityWhere = " WHERE LOWER(city) = LOWER(:city)";
			evParams.addValue("city", city);
		} else {
			cityWhere = "";
		}
		Map<String, Object> evCounts = section("kpis.events", () -> db.queryForMap(
				"SELECT COUNT(*) AS total_events, "
						+ "COUNT(*) FILTER (WHERE status = 'published') AS published_events "
						+ "FROM events" + cityWhere,
				evParams), Map.of());

		Map<String, Object> pendingPayouts = section("kpis.pendingPayouts", () -> db.queryForMap(
				"SELECT COUNT(*) AS cnt, COALESCE(ROUND(SUM(amount) * 100), 0) AS cents "
						+ "FROM payouts WHERE status IN ('pending', 'approved', 'scheduled')",
				Map.of()), Map.of());

		Map<String, Object> kpis = new LinkedHashMap<>();
		kpis.put("grossRevenueCents", grossRevenueCents);
		kpis.put("grossRevenueDeltaPct", grossDelta);
		kpis.put("platformFeesCents", platformFeesCents);
		kpis.put("ticketsSold", ticketsSold);
		kpis.put("ticketsSoldDeltaPct", ticketsDelta);
		kpis.put("publishedEvents", longVal(evCounts.get("published_events")));
		kpis.put("totalEvents", longVal(evCounts.get("total_events")));
		kpis.put("totalUsers", safeCount("kpis.totalUsers", "SELECT COUNT(*) FROM users"));
		kpis.put("newUsersInRange", newUsers);
		kpis.put("newUsersDeltaPct", newUsersDelta);
		kpis.put("activeUsersInRange", activeUsers);
		kpis.put("pendingPayoutsCents", longVal(pendingPayouts.get("cents")));
		kpis.put("pendingPayoutsCount", longVal(pendingPayouts.get("cnt")));
		kpis.put("openReportsCount", safeCount("kpis.openReports", "SELECT COUNT(*) FROM admin_reports WHERE status = 'open'"));
		kpis.put("pendingApplicationsCount", safeCount("kpis.pendingApplications", "SELECT COUNT(*) FROM organizers WHERE status = 'pending_review'"));
		kpis.put("openSupportCount", safeCount("kpis.openSupport", "SELECT COUNT(*) FROM support_requests WHERE status = 'open'"));
		return kpis;
	}

	private Map<String, Object> queryOrderTotals(Instant from, Instant to, String city) {
		MapSqlParameterSource params = new MapSqlParameterSource();
		StringBuilder sql = new StringBuilder(
				"SELECT COALESCE(ROUND(SUM(o.total) * 100), 0) AS gross_cents, "
						+ "COALESCE(ROUND(SUM(o.platform_fee) * 100), 0) AS fee_cents "
						+ "FROM orders o JOIN events e ON e.id = o.event_id "
						+ "WHERE o.status IN ('paid', 'completed')");
		if (from != null) {
			sql.append(" AND o.created_at >= :from");
			params.addValue("from", Timestamp.from(from));
		}
		if (to != null) {
			sql.append(" AND o.created_at < :to");
			params.addValue("to", Timestamp.from(to));
		}
		if (city != null) {
			sql.append(" AND LOWER(e.city) = LOWER(:city)");
			params.addValue("city", city);
		}
		return db.queryForMap(sql.toString(), params);
	}

	private long queryTicketsSold(Instant from, Instant to, String city) {
		MapSqlParameterSource params = new MapSqlParameterSource();
		StringBuilder sql = new StringBuilder(
				"SELECT COUNT(*) FROM tickets t JOIN events e ON e.id = t.event_id "
						+ "WHERE t.status IN ('valid', 'used')");
		if (from != null) {
			sql.append(" AND t.created_at >= :from");
			params.addValue("from", Timestamp.from(from));
		}
		if (to != null) {
			sql.append(" AND t.created_at < :to");
			params.addValue("to", Timestamp.from(to));
		}
		if (city != null) {
			sql.append(" AND LOWER(e.city) = LOWER(:city)");
			params.addValue("city", city);
		}
		Long n = db.queryForObject(sql.toString(), params, Long.class);
		return n == null ? 0L : n;
	}

	private long queryNewUsers(Instant from, Instant to) {
		MapSqlParameterSource params = new MapSqlParameterSource();
		StringBuilder sql = new StringBuilder("SELECT COUNT(*) FROM users WHERE 1=1");
		if (from != null) {
			sql.append(" AND created_at >= :from");
			params.addValue("from", Timestamp.from(from));
		}
		if (to != null) {
			sql.append(" AND created_at < :to");
			params.addValue("to", Timestamp.from(to));
		}
		Long n = db.queryForObject(sql.toString(), params, Long.class);
		return n == null ? 0L : n;
	}

	private long queryActiveUsers(Instant from, String city) {
		MapSqlParameterSource params = new MapSqlParameterSource();
		String timeFilterOrd = from != null ? " AND o.created_at >= :from" : "";
		String timeFilterPost = from != null ? " AND p.created_at >= :from" : "";
		String timeFilterReact = from != null ? " AND r.created_at >= :from" : "";
		String timeFilterFi = from != null ? " AND fi.created_at >= :from" : "";
		String cityFilterOrd = city != null ? " AND LOWER(e.city) = LOWER(:city)" : "";
		String cityFilterPost = city != null ? " AND LOWER(p.city) = LOWER(:city)" : "";
		String cityFilterFi = city != null ? " AND LOWER(COALESCE(fi.city, '')) = LOWER(:city)" : "";
		if (from != null) params.addValue("from", Timestamp.from(from));
		if (city != null) params.addValue("city", city);

		String sql = "SELECT COUNT(DISTINCT uid) FROM ("
				+ "SELECT o.user_id AS uid FROM orders o JOIN events e ON e.id = o.event_id WHERE o.user_id IS NOT NULL" + timeFilterOrd + cityFilterOrd
				+ " UNION "
				+ "SELECT p.author_user_id AS uid FROM social_posts p WHERE 1=1" + timeFilterPost + cityFilterPost
				+ " UNION "
				+ "SELECT r.user_id AS uid FROM social_post_reactions r JOIN social_posts p ON p.id = r.post_id WHERE 1=1" + timeFilterReact + cityFilterPost
				+ " UNION "
				+ "SELECT fi.user_id AS uid FROM feed_interactions fi WHERE fi.user_id IS NOT NULL" + timeFilterFi + cityFilterFi
				+ ") active_u";
		Long n = db.queryForObject(sql, params, Long.class);
		return n == null ? 0L : n;
	}

	private List<Map<String, Object>> buildRevenueSeries(String range, Instant from, String city) {
		boolean weekly = "90d".equals(range) || "all".equals(range);
		String truncUnit = weekly ? "week" : "day";
		MapSqlParameterSource params = new MapSqlParameterSource();
		StringBuilder orderWhere = new StringBuilder("WHERE o.status IN ('paid', 'completed')");
		StringBuilder ticketWhere = new StringBuilder("WHERE t.status IN ('valid', 'used')");
		if (from != null) {
			orderWhere.append(" AND o.created_at >= :from");
			ticketWhere.append(" AND t.created_at >= :from");
			params.addValue("from", Timestamp.from(from));
		}
		if (city != null) {
			orderWhere.append(" AND LOWER(e.city) = LOWER(:city)");
			ticketWhere.append(" AND LOWER(e.city) = LOWER(:city)");
			params.addValue("city", city);
		}

		String sql = "WITH ord_b AS ("
				+ "  SELECT TO_CHAR(DATE_TRUNC('" + truncUnit + "', o.created_at AT TIME ZONE 'Africa/Johannesburg'), 'YYYY-MM-DD') AS bucket, "
				+ "         COALESCE(ROUND(SUM(o.total) * 100), 0) AS revenue_cents, "
				+ "         COUNT(*) AS orders_count "
				+ "  FROM orders o JOIN events e ON e.id = o.event_id "
				+ orderWhere + " GROUP BY 1"
				+ "), tkt_b AS ("
				+ "  SELECT TO_CHAR(DATE_TRUNC('" + truncUnit + "', t.created_at AT TIME ZONE 'Africa/Johannesburg'), 'YYYY-MM-DD') AS bucket, "
				+ "         COUNT(*) AS tickets_sold "
				+ "  FROM tickets t JOIN events e ON e.id = t.event_id "
				+ ticketWhere + " GROUP BY 1"
				+ ") "
				+ "SELECT COALESCE(o.bucket, t.bucket) AS bucket, "
				+ "       COALESCE(o.revenue_cents, 0) AS revenue_cents, "
				+ "       COALESCE(t.tickets_sold, 0) AS tickets_sold, "
				+ "       COALESCE(o.orders_count, 0) AS orders_count "
				+ "FROM ord_b o FULL OUTER JOIN tkt_b t ON o.bucket = t.bucket "
				+ "ORDER BY bucket ASC";

		List<Map<String, Object>> rows = db.queryForList(sql, params);
		List<Map<String, Object>> result = new ArrayList<>(rows.size());
		for (Map<String, Object> r : rows) {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("bucket", strVal(r.get("bucket")));
			m.put("revenueCents", longVal(r.get("revenue_cents")));
			m.put("ticketsSold", longVal(r.get("tickets_sold")));
			m.put("ordersCount", longVal(r.get("orders_count")));
			result.add(m);
		}
		return result;
	}

	private List<Map<String, Object>> buildEventsByCity(Instant from) {
		MapSqlParameterSource params = new MapSqlParameterSource();
		String ordTime = from != null ? " AND o.created_at >= :from" : "";
		String tktTime = from != null ? " AND t.created_at >= :from" : "";
		if (from != null) params.addValue("from", Timestamp.from(from));

		String sql = "SELECT COALESCE(NULLIF(TRIM(e.city), ''), 'Unspecified') AS city, "
				+ "COUNT(DISTINCT e.id) AS events_count, "
				+ "COALESCE((SELECT COUNT(*) FROM tickets t JOIN events e2 ON e2.id = t.event_id "
				+ "  WHERE COALESCE(NULLIF(TRIM(e2.city), ''), 'Unspecified') = COALESCE(NULLIF(TRIM(e.city), ''), 'Unspecified') "
				+ "  AND t.status IN ('valid','used')" + tktTime + "), 0) AS tickets_sold, "
				+ "COALESCE((SELECT ROUND(SUM(o.total) * 100) FROM orders o JOIN events e3 ON e3.id = o.event_id "
				+ "  WHERE COALESCE(NULLIF(TRIM(e3.city), ''), 'Unspecified') = COALESCE(NULLIF(TRIM(e.city), ''), 'Unspecified') "
				+ "  AND o.status IN ('paid','completed')" + ordTime + "), 0) AS revenue_cents "
				+ "FROM (SELECT ev.id, COALESCE(NULLIF(TRIM(ev.city), ''), 'Unspecified') AS city FROM events ev) e GROUP BY e.city ORDER BY revenue_cents DESC, tickets_sold DESC, events_count DESC LIMIT 12";

		List<Map<String, Object>> rows = db.queryForList(sql, params);
		List<Map<String, Object>> result = new ArrayList<>(rows.size());
		for (Map<String, Object> r : rows) {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("city", strVal(r.get("city")));
			m.put("eventsCount", longVal(r.get("events_count")));
			m.put("ticketsSold", longVal(r.get("tickets_sold")));
			m.put("revenueCents", longVal(r.get("revenue_cents")));
			result.add(m);
		}
		return result;
	}

	private List<Map<String, Object>> buildEventsByCategory(Instant from, String city) {
		MapSqlParameterSource params = new MapSqlParameterSource();
		String ordTime = from != null ? " AND o.created_at >= :from" : "";
		String tktTime = from != null ? " AND t.created_at >= :from" : "";
		String cityWhere = city != null ? " WHERE LOWER(e.city) = LOWER(:city)" : "";
		String cityAnd2 = city != null ? " AND LOWER(e2.city) = LOWER(:city)" : "";
		String cityAnd3 = city != null ? " AND LOWER(e3.city) = LOWER(:city)" : "";
		if (from != null) params.addValue("from", Timestamp.from(from));
		if (city != null) params.addValue("city", city);

		String sql = "SELECT COALESCE(NULLIF(TRIM(e.category), ''), 'Other') AS category, "
				+ "COUNT(DISTINCT e.id) AS events_count, "
				+ "COALESCE((SELECT COUNT(*) FROM tickets t JOIN events e2 ON e2.id = t.event_id "
				+ "  WHERE COALESCE(NULLIF(TRIM(e2.category), ''), 'Other') = COALESCE(NULLIF(TRIM(e.category), ''), 'Other') "
				+ "  AND t.status IN ('valid','used')" + tktTime + cityAnd2 + "), 0) AS tickets_sold, "
				+ "COALESCE((SELECT ROUND(SUM(o.total) * 100) FROM orders o JOIN events e3 ON e3.id = o.event_id "
				+ "  WHERE COALESCE(NULLIF(TRIM(e3.category), ''), 'Other') = COALESCE(NULLIF(TRIM(e.category), ''), 'Other') "
				+ "  AND o.status IN ('paid','completed')" + ordTime + cityAnd3 + "), 0) AS revenue_cents "
				+ "FROM (SELECT ev.id, ev.city, COALESCE(NULLIF(TRIM(ev.category), ''), 'Other') AS category FROM events ev) e" + cityWhere + " GROUP BY e.category ORDER BY revenue_cents DESC, tickets_sold DESC, events_count DESC LIMIT 12";

		List<Map<String, Object>> rows = db.queryForList(sql, params);
		List<Map<String, Object>> result = new ArrayList<>(rows.size());
		for (Map<String, Object> r : rows) {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("category", strVal(r.get("category")));
			m.put("eventsCount", longVal(r.get("events_count")));
			m.put("ticketsSold", longVal(r.get("tickets_sold")));
			m.put("revenueCents", longVal(r.get("revenue_cents")));
			result.add(m);
		}
		return result;
	}

	/**
	 * Top organisers by revenue/tickets. Explicitly selects ONLY public organiser identity & aggregates
	 * (never bank_name, bank_account_last4, bank_account_enc, or contact details).
	 */
	private List<Map<String, Object>> buildTopOrganisers(Instant from, String city) {
		MapSqlParameterSource params = new MapSqlParameterSource();
		String ordTime = from != null ? " AND o.created_at >= :from" : "";
		String tktTime = from != null ? " AND t.created_at >= :from" : "";
		String evCity = city != null ? " AND LOWER(e.city) = LOWER(:city)" : "";
		if (from != null) params.addValue("from", Timestamp.from(from));
		if (city != null) params.addValue("city", city);

		String sql = "SELECT org.id AS organiser_id, org.business_name AS name, COALESCE(org.slug, '') AS slug, "
				+ "(SELECT COUNT(*) FROM events e WHERE e.organizer_id = org.id" + evCity + ") AS events_count, "
				+ "COALESCE((SELECT COUNT(*) FROM tickets t JOIN events e ON e.id = t.event_id "
				+ "  WHERE e.organizer_id = org.id AND t.status IN ('valid','used')" + tktTime + evCity + "), 0) AS tickets_sold, "
				+ "COALESCE((SELECT ROUND(SUM(o.total) * 100) FROM orders o JOIN events e ON e.id = o.event_id "
				+ "  WHERE e.organizer_id = org.id AND o.status IN ('paid','completed')" + ordTime + evCity + "), 0) AS gross_revenue_cents, "
				+ "COALESCE((SELECT STRING_AGG(ps.cnt || ' ' || ps.status, ' · ' ORDER BY ps.cnt DESC) "
				+ "  FROM (SELECT p.status, COUNT(*) AS cnt FROM payouts p WHERE p.organizer_id = org.id GROUP BY p.status) ps), 'No payouts') AS payout_summary "
				+ "FROM organizers org "
				+ "WHERE org.status = 'approved' "
				+ "ORDER BY gross_revenue_cents DESC, tickets_sold DESC, events_count DESC LIMIT 15";

		List<Map<String, Object>> rows = db.queryForList(sql, params);
		List<Map<String, Object>> result = new ArrayList<>(rows.size());
		for (Map<String, Object> r : rows) {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("organiserId", strVal(r.get("organiser_id")));
			m.put("name", strVal(r.get("name")));
			m.put("slug", strVal(r.get("slug")));
			m.put("eventsCount", longVal(r.get("events_count")));
			m.put("ticketsSold", longVal(r.get("tickets_sold")));
			m.put("grossRevenueCents", longVal(r.get("gross_revenue_cents")));
			m.put("payoutStatusSummary", strVal(r.get("payout_summary")));
			result.add(m);
		}
		return result;
	}

	private List<Map<String, Object>> buildPayoutPipeline(Instant from) {
		MapSqlParameterSource params = new MapSqlParameterSource();
		String where = "";
		if (from != null) {
			where = " WHERE created_at >= :from";
			params.addValue("from", Timestamp.from(from));
		}
		String sql = "SELECT UPPER(COALESCE(status, 'PENDING')) AS status, "
				+ "COUNT(*) AS cnt, COALESCE(ROUND(SUM(amount) * 100), 0) AS amount_cents "
				+ "FROM payouts" + where + " GROUP BY 1 ORDER BY amount_cents DESC, cnt DESC";
		List<Map<String, Object>> rows = db.queryForList(sql, params);
		List<Map<String, Object>> result = new ArrayList<>(rows.size());
		for (Map<String, Object> r : rows) {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("status", strVal(r.get("status")));
			m.put("count", longVal(r.get("cnt")));
			m.put("amountCents", longVal(r.get("amount_cents")));
			result.add(m);
		}
		return result;
	}

	private Map<String, Object> buildSystemHealth(Instant now) {
		boolean reachable = false;
		long latencyMs = -1L;
		long start = System.nanoTime();
		try (Connection c = dataSource.getConnection(); Statement st = c.createStatement()) {
			st.setQueryTimeout(2);
			st.execute("SELECT 1");
			latencyMs = (System.nanoTime() - start) / 1_000_000L;
			reachable = true;
		} catch (Exception ignored) {
			reachable = false;
		}

		Map<String, Object> health = new LinkedHashMap<>();
		health.put("dbReachable", reachable);
		health.put("dbLatencyMs", latencyMs);
		health.put("totalPosts", safeCount("systemHealth.totalPosts", "SELECT COUNT(*) FROM social_posts"));
		health.put("totalOrders", safeCount("systemHealth.totalOrders", "SELECT COUNT(*) FROM orders"));
		health.put("totalEvents", safeCount("systemHealth.totalEvents", "SELECT COUNT(*) FROM events"));
		health.put("pendingModerationCount", safeCount("systemHealth.pendingModerationCount", "SELECT COUNT(*) FROM admin_reports WHERE status = 'open'"));
		health.put("pendingDeletionsCount", safeCount("systemHealth.pendingDeletionsCount", "SELECT COUNT(*) FROM data_deletion_requests WHERE status = 'pending'"));
		health.put("pendingApplicationsCount", safeCount("systemHealth.pendingApplicationsCount", "SELECT COUNT(*) FROM organizers WHERE status = 'pending_review'"));
		health.put("openSupportCount", safeCount("systemHealth.openSupportCount", "SELECT COUNT(*) FROM support_requests WHERE status = 'open'"));
		health.put("serverTimestampUtc", now.toString());
		return health;
	}

	private Map<String, Object> buildTrending(Instant from, String city) {
		Map<String, Object> trending = new LinkedHashMap<>();
		trending.put("topPosters", section("trending.topPosters", () -> buildTopPosters(from, city), List.of()));
		trending.put("trendingEvents", section("trending.trendingEvents", () -> buildTrendingEvents(from, city), List.of()));
		trending.put("trendingVenues", section("trending.trendingVenues", () -> buildTrendingVenues(from, city), List.of()));
		trending.put("trendingCities", section("trending.trendingCities", () -> buildTrendingCities(from), List.of()));
		trending.put("topPosts", section("trending.topPosts", () -> buildTopPosts(from, city), List.of()));
		return trending;
	}

	private List<Map<String, Object>> buildTopPosters(Instant from, String city) {
		MapSqlParameterSource params = new MapSqlParameterSource();
		StringBuilder where = new StringBuilder("WHERE 1=1");
		if (from != null) {
			where.append(" AND p.created_at >= :from");
			params.addValue("from", Timestamp.from(from));
		}
		if (city != null) {
			where.append(" AND LOWER(p.city) = LOWER(:city)");
			params.addValue("city", city);
		}
		String sql = "SELECT p.author_user_id AS user_id, "
				+ "COALESCE(NULLIF(TRIM(up.display_name), ''), NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), ''), 'Azantix Member') AS display_name, "
				+ "COALESCE(up.handle, '') AS handle, "
				+ "MAX(p.author_role_badge) AS role_badge, "
				+ "MAX(NULLIF(TRIM(p.city), '')) AS city, "
				+ "COUNT(p.id) AS posts_count, "
				+ "COALESCE(SUM(p.like_count), 0) AS reactions_received, "
				+ "COALESCE(SUM(p.comment_count), 0) AS comments_received "
				+ "FROM social_posts p "
				+ "JOIN users u ON u.id = p.author_user_id "
				+ "LEFT JOIN user_profiles up ON up.user_id = u.id "
				+ where + " "
				+ "GROUP BY p.author_user_id, up.display_name, u.first_name, u.last_name, up.handle "
				+ "ORDER BY (COUNT(p.id) * 3 + COALESCE(SUM(p.like_count), 0) + COALESCE(SUM(p.comment_count), 0) * 2) DESC, posts_count DESC "
				+ "LIMIT 8";

		List<Map<String, Object>> rows = db.queryForList(sql, params);
		List<Map<String, Object>> out = new ArrayList<>(rows.size());
		for (Map<String, Object> r : rows) {
			long postsCount = longVal(r.get("posts_count"));
			long reactions = longVal(r.get("reactions_received"));
			long comments = longVal(r.get("comments_received"));
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("userId", strVal(r.get("user_id")));
			m.put("displayName", strVal(r.get("display_name")));
			m.put("handle", strVal(r.get("handle")));
			m.put("roleBadge", strVal(r.get("role_badge")));
			m.put("city", strVal(r.get("city")));
			m.put("postsCount", postsCount);
			m.put("reactionsReceived", reactions);
			m.put("commentsReceived", comments);
			m.put("engagementScore", postsCount * 3L + reactions + comments * 2L);
			out.add(m);
		}
		return out;
	}

	private List<Map<String, Object>> buildTrendingEvents(Instant from, String city) {
		MapSqlParameterSource params = new MapSqlParameterSource();
		String tktTime = from != null ? " AND t.created_at >= :from" : "";
		String ordTime = from != null ? " AND o.created_at >= :from" : "";
		String fiTime = from != null ? " AND fi.created_at >= :from" : "";
		String cityWhere = city != null ? " AND LOWER(e.city) = LOWER(:city)" : "";
		if (from != null) params.addValue("from", Timestamp.from(from));
		if (city != null) params.addValue("city", city);

		String sql = "SELECT e.id AS event_id, e.title, e.slug, e.city, e.venue_name, e.category, "
				+ "COALESCE((SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status IN ('valid','used')" + tktTime + "), 0) AS tickets_sold, "
				+ "COALESCE((SELECT ROUND(SUM(o.total) * 100) FROM orders o WHERE o.event_id = e.id AND o.status IN ('paid','completed')" + ordTime + "), 0) AS revenue_cents, "
				+ "COALESCE((SELECT COUNT(*) FROM feed_interactions fi WHERE fi.target_id = e.id" + fiTime + "), 0) AS feed_interactions "
				+ "FROM events e "
				+ "WHERE e.status = 'published'" + cityWhere + " "
				+ "ORDER BY (COALESCE((SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status IN ('valid','used')" + tktTime + "), 0) * 4 "
				+ "  + COALESCE((SELECT COUNT(*) FROM feed_interactions fi WHERE fi.target_id = e.id" + fiTime + "), 0)) DESC, revenue_cents DESC "
				+ "LIMIT 8";

		List<Map<String, Object>> rows = db.queryForList(sql, params);
		List<Map<String, Object>> out = new ArrayList<>(rows.size());
		for (Map<String, Object> r : rows) {
			long ticketsSold = longVal(r.get("tickets_sold"));
			long interactions = longVal(r.get("feed_interactions"));
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("eventId", strVal(r.get("event_id")));
			m.put("title", strVal(r.get("title")));
			m.put("slug", strVal(r.get("slug")));
			m.put("city", strVal(r.get("city")));
			m.put("venueName", strVal(r.get("venue_name")));
			m.put("category", strVal(r.get("category")));
			m.put("ticketsSold", ticketsSold);
			m.put("revenueCents", longVal(r.get("revenue_cents")));
			m.put("feedInteractions", interactions);
			m.put("trendScore", ticketsSold * 4L + interactions);
			out.add(m);
		}
		return out;
	}

	private List<Map<String, Object>> buildTrendingVenues(Instant from, String city) {
		MapSqlParameterSource params = new MapSqlParameterSource();
		String tktTime = from != null ? " AND t.created_at >= :from" : "";
		String ordTime = from != null ? " AND o.created_at >= :from" : "";
		String cityWhere = city != null ? " AND LOWER(e.city) = LOWER(:city)" : "";
		if (from != null) params.addValue("from", Timestamp.from(from));
		if (city != null) params.addValue("city", city);

		String sql = "SELECT e.venue_name, e.city, "
				+ "COUNT(DISTINCT e.id) AS events_count, "
				+ "COALESCE(SUM(t_agg.cnt), 0) AS tickets_sold, "
				+ "COALESCE(SUM(o_agg.rev), 0) AS revenue_cents "
				+ "FROM events e "
				+ "LEFT JOIN (SELECT event_id, COUNT(*) AS cnt FROM tickets t WHERE t.status IN ('valid','used')" + tktTime + " GROUP BY event_id) t_agg ON t_agg.event_id = e.id "
				+ "LEFT JOIN (SELECT event_id, ROUND(SUM(total) * 100) AS rev FROM orders o WHERE o.status IN ('paid','completed')" + ordTime + " GROUP BY event_id) o_agg ON o_agg.event_id = e.id "
				+ "WHERE NULLIF(TRIM(e.venue_name), '') IS NOT NULL" + cityWhere + " "
				+ "GROUP BY e.venue_name, e.city "
				+ "ORDER BY (COUNT(DISTINCT e.id) * 2 + COALESCE(SUM(t_agg.cnt), 0) * 3) DESC, revenue_cents DESC "
				+ "LIMIT 8";

		List<Map<String, Object>> rows = db.queryForList(sql, params);
		List<Map<String, Object>> out = new ArrayList<>(rows.size());
		for (Map<String, Object> r : rows) {
			long eventsCount = longVal(r.get("events_count"));
			long ticketsSold = longVal(r.get("tickets_sold"));
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("venueName", strVal(r.get("venue_name")));
			m.put("city", strVal(r.get("city")));
			m.put("eventsCount", eventsCount);
			m.put("ticketsSold", ticketsSold);
			m.put("revenueCents", longVal(r.get("revenue_cents")));
			m.put("activityScore", eventsCount * 2L + ticketsSold * 3L);
			out.add(m);
		}
		return out;
	}

	private List<Map<String, Object>> buildTrendingCities(Instant from) {
		MapSqlParameterSource params = new MapSqlParameterSource();
		String tktTime = from != null ? " AND t.created_at >= :from" : "";
		String postTime = from != null ? " AND p.created_at >= :from" : "";
		String fiTime = from != null ? " AND fi.created_at >= :from" : "";
		if (from != null) params.addValue("from", Timestamp.from(from));

		String sql = "WITH ev_c AS ("
				+ "  SELECT NULLIF(TRIM(e.city), '') AS city, COUNT(DISTINCT e.id) AS events_count, "
				+ "         COALESCE(SUM(t_agg.cnt), 0) AS tickets_sold "
				+ "  FROM events e "
				+ "  LEFT JOIN (SELECT event_id, COUNT(*) AS cnt FROM tickets t WHERE t.status IN ('valid','used')" + tktTime + " GROUP BY event_id) t_agg ON t_agg.event_id = e.id "
				+ "  WHERE NULLIF(TRIM(e.city), '') IS NOT NULL GROUP BY 1"
				+ "), post_c AS ("
				+ "  SELECT NULLIF(TRIM(p.city), '') AS city, COUNT(*) AS posts_count "
				+ "  FROM social_posts p WHERE NULLIF(TRIM(p.city), '') IS NOT NULL" + postTime + " GROUP BY 1"
				+ "), fi_c AS ("
				+ "  SELECT NULLIF(TRIM(fi.city), '') AS city, COUNT(*) AS interactions_count "
				+ "  FROM feed_interactions fi WHERE NULLIF(TRIM(fi.city), '') IS NOT NULL" + fiTime + " GROUP BY 1"
				+ ") "
				+ "SELECT COALESCE(ev_c.city, post_c.city, fi_c.city) AS city, "
				+ "       COALESCE(ev_c.events_count, 0) AS events_count, "
				+ "       COALESCE(ev_c.tickets_sold, 0) AS tickets_sold, "
				+ "       COALESCE(post_c.posts_count, 0) AS posts_count, "
				+ "       COALESCE(fi_c.interactions_count, 0) AS interactions_count "
				+ "FROM ev_c "
				+ "FULL OUTER JOIN post_c ON LOWER(ev_c.city) = LOWER(post_c.city) "
				+ "FULL OUTER JOIN fi_c ON LOWER(COALESCE(ev_c.city, post_c.city)) = LOWER(fi_c.city) "
				+ "WHERE COALESCE(ev_c.city, post_c.city, fi_c.city) IS NOT NULL "
				+ "ORDER BY (COALESCE(ev_c.events_count, 0) * 3 + COALESCE(ev_c.tickets_sold, 0) * 4 + COALESCE(post_c.posts_count, 0) * 2 + COALESCE(fi_c.interactions_count, 0)) DESC "
				+ "LIMIT 8";

		List<Map<String, Object>> rows = db.queryForList(sql, params);
		List<Map<String, Object>> out = new ArrayList<>(rows.size());
		for (Map<String, Object> r : rows) {
			long ev = longVal(r.get("events_count"));
			long tkt = longVal(r.get("tickets_sold"));
			long posts = longVal(r.get("posts_count"));
			long inter = longVal(r.get("interactions_count"));
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("city", strVal(r.get("city")));
			m.put("eventsCount", ev);
			m.put("ticketsSold", tkt);
			m.put("postsCount", posts);
			m.put("interactionsCount", inter);
			m.put("activityScore", ev * 3L + tkt * 4L + posts * 2L + inter);
			out.add(m);
		}
		return out;
	}

	private List<Map<String, Object>> buildTopPosts(Instant from, String city) {
		MapSqlParameterSource params = new MapSqlParameterSource();
		StringBuilder where = new StringBuilder("WHERE 1=1");
		if (from != null) {
			where.append(" AND p.created_at >= :from");
			params.addValue("from", Timestamp.from(from));
		}
		if (city != null) {
			where.append(" AND LOWER(p.city) = LOWER(:city)");
			params.addValue("city", city);
		}
		String sql = "SELECT p.id AS post_id, p.caption, p.city, p.author_role_badge AS role_badge, "
				+ "p.like_count AS reactions_count, p.comment_count AS comments_count, p.created_at, "
				+ "COALESCE(NULLIF(TRIM(up.display_name), ''), NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), ''), 'Azantix Member') AS author_name, "
				+ "COALESCE(up.handle, '') AS author_handle "
				+ "FROM social_posts p "
				+ "JOIN users u ON u.id = p.author_user_id "
				+ "LEFT JOIN user_profiles up ON up.user_id = u.id "
				+ where + " "
				+ "ORDER BY (p.like_count + p.comment_count * 2) DESC, p.created_at DESC "
				+ "LIMIT 6";

		List<Map<String, Object>> rows = db.queryForList(sql, params);
		List<Map<String, Object>> out = new ArrayList<>(rows.size());
		for (Map<String, Object> r : rows) {
			String caption = strVal(r.get("caption")).replaceAll("\\s+", " ").trim();
			String preview = caption.length() > 110 ? caption.substring(0, 107) + "..." : caption;
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("postId", strVal(r.get("post_id")));
			m.put("authorName", strVal(r.get("author_name")));
			m.put("authorHandle", strVal(r.get("author_handle")));
			m.put("roleBadge", strVal(r.get("role_badge")));
			m.put("city", strVal(r.get("city")));
			m.put("captionPreview", preview);
			m.put("reactionsCount", longVal(r.get("reactions_count")));
			m.put("commentsCount", longVal(r.get("comments_count")));
			m.put("createdAt", r.get("created_at") == null ? "" : r.get("created_at").toString());
			out.add(m);
		}
		return out;
	}

	private String getEmbedUrlRaw() {
		List<String> rows = db.queryForList(
				"SELECT value FROM platform_settings WHERE key = :k",
				new MapSqlParameterSource("k", POWERBI_SETTING_KEY),
				String.class);
		if (rows.isEmpty() || rows.get(0) == null || rows.get(0).isBlank()) return null;
		return rows.get(0).trim();
	}

	// ---------- Pure helpers (unit-tested) ----------

	static String normalizeRange(String rangeParam) {
		if (rangeParam == null || rangeParam.isBlank()) return "30d";
		String r = rangeParam.trim().toLowerCase(Locale.ROOT);
		if (!VALID_RANGES.contains(r)) {
			throw ApiException.bad("Range must be one of 7d, 30d, 90d, or all");
		}
		return r;
	}

	static String normalizeCity(String cityParam) {
		if (cityParam == null || cityParam.isBlank()) return null;
		String c = cityParam.trim();
		if ("all".equalsIgnoreCase(c)) return null;
		if (c.length() > 100) throw ApiException.bad("City filter is too long");
		return c;
	}

	static Instant rangeStart(String range, Instant now) {
		return switch (range) {
			case "7d" -> now.minus(Duration.ofDays(7));
			case "30d" -> now.minus(Duration.ofDays(30));
			case "90d" -> now.minus(Duration.ofDays(90));
			case "all" -> null;
			default -> throw ApiException.bad("Invalid range");
		};
	}

	static Instant previousRangeStart(String range, Instant now) {
		return switch (range) {
			case "7d" -> now.minus(Duration.ofDays(14));
			case "30d" -> now.minus(Duration.ofDays(60));
			case "90d" -> now.minus(Duration.ofDays(180));
			case "all" -> null;
			default -> throw ApiException.bad("Invalid range");
		};
	}

	static Double computeDeltaPct(long current, long previous) {
		if (previous == 0) {
			return current == 0 ? null : 100.0;
		}
		double pct = ((double) (current - previous) / (double) previous) * 100.0;
		return BigDecimal.valueOf(pct).setScale(1, RoundingMode.HALF_UP).doubleValue();
	}

	/**
	 * Validates an optional Microsoft Power BI report embed URL.
	 * Blank/null clears the setting. Non-blank URLs must use HTTPS and an allowlisted Microsoft Power BI host.
	 */
	public static String validatePowerBiEmbedUrl(String rawUrl) {
		if (rawUrl == null || rawUrl.isBlank()) return null;
		String trimmed = rawUrl.trim();
		if (trimmed.length() > 2000) {
			throw ApiException.bad("Power BI embed URL is too long");
		}
		for (int i = 0; i < trimmed.length(); i++) {
			char ch = trimmed.charAt(i);
			if (Character.isWhitespace(ch) || Character.isISOControl(ch)) {
				throw ApiException.bad("Power BI embed URL must not contain whitespace or control characters");
			}
		}
		URI uri;
		try {
			uri = URI.create(trimmed);
		} catch (IllegalArgumentException e) {
			throw ApiException.bad("Invalid Power BI embed URL");
		}
		if (!"https".equalsIgnoreCase(uri.getScheme())) {
			throw ApiException.bad("Power BI embed URL must use https://");
		}
		String host = uri.getHost();
		if (host == null || !ALLOWED_POWERBI_HOSTS.contains(host.toLowerCase(Locale.ROOT))) {
			throw ApiException.bad("Power BI embed URL must be hosted on app.powerbi.com or app.fabric.microsoft.com");
		}
		return trimmed;
	}

	/**
	 * Escapes one CSV field per RFC-4180 and neutralizes spreadsheet formula injection (=, +, -, @, tab, CR).
	 */
	public static String escapeCsvCell(String raw) {
		if (raw == null) return "";
		String s = raw;
		if (!s.isEmpty()) {
			char first = s.charAt(0);
			if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
				s = "'" + s;
			}
		}
		boolean needsQuotes = s.indexOf(',') >= 0 || s.indexOf('"') >= 0 || s.indexOf('\n') >= 0 || s.indexOf('\r') >= 0;
		if (!needsQuotes) return s;
		return "\"" + s.replace("\"", "\"\"") + "\"";
	}

	static void appendCsvRow(StringBuilder sb, List<String> cells) {
		for (int i = 0; i < cells.size(); i++) {
			if (i > 0) sb.append(',');
			sb.append(escapeCsvCell(cells.get(i)));
		}
		sb.append("\r\n");
	}

	static String centsToZar(long cents) {
		return BigDecimal.valueOf(cents, 2).toPlainString();
	}

	/**
	 * Runs one dashboard section. On an unexpected runtime failure (e.g. a SQL error) logs a warning
	 * with the section name and returns the fallback, so the rest of the overview still loads.
	 */
	private <T> T section(String name, java.util.function.Supplier<T> query, T fallback) {
		try {
			return query.get();
		} catch (RuntimeException ex) {
			Throwable root = ex;
			while (root.getCause() != null && root.getCause() != root) root = root.getCause();
			log.warn("Admin BI section '{}' failed; returning fallback. {}: {}", name,
					root.getClass().getSimpleName(), root.getMessage());
			return fallback;
		}
	}

	private long safeCount(String name, String sql) {
		return section(name, () -> count(sql), 0L);
	}

	private static Map<String, Object> emptyKpis() {
		Map<String, Object> kpis = new LinkedHashMap<>();
		for (String k : List.of("grossRevenueCents", "platformFeesCents", "ticketsSold", "publishedEvents", "totalEvents",
				"totalUsers", "newUsersInRange", "activeUsersInRange", "pendingPayoutsCents", "pendingPayoutsCount",
				"openReportsCount", "pendingApplicationsCount", "openSupportCount")) {
			kpis.put(k, 0L);
		}
		kpis.put("grossRevenueDeltaPct", null);
		kpis.put("ticketsSoldDeltaPct", null);
		kpis.put("newUsersDeltaPct", null);
		return kpis;
	}

	private static Map<String, Object> emptyHealth(Instant now) {
		Map<String, Object> health = new LinkedHashMap<>();
		health.put("dbReachable", false);
		health.put("dbLatencyMs", -1L);
		for (String k : List.of("totalPosts", "totalOrders", "totalEvents", "pendingModerationCount",
				"pendingDeletionsCount", "pendingApplicationsCount", "openSupportCount")) {
			health.put(k, 0L);
		}
		health.put("serverTimestampUtc", now.toString());
		return health;
	}

	private long count(String sql) {
		Long n = db.queryForObject(sql, Map.of(), Long.class);
		return n == null ? 0L : n;
	}

	private static long longVal(Object v) {
		if (v == null) return 0L;
		if (v instanceof Number n) return n.longValue();
		return Long.parseLong(v.toString());
	}

	private static String strVal(Object v) {
		return v == null ? "" : v.toString();
	}
}

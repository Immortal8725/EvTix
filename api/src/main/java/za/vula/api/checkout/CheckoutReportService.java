package za.vula.api.checkout;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import za.vula.api.common.ApiException;

@Service
public class CheckoutReportService {
	private static final ZoneId SAST = ZoneId.of("Africa/Johannesburg");
	private final NamedParameterJdbcTemplate db;

	public CheckoutReportService(NamedParameterJdbcTemplate db) {
		this.db = db;
	}

	public Map<String, Object> report(String range, String from, String to, String eventId, String organiserId) {
		Window w = window(range, from, to);
		MapSqlParameterSource p = params(w, eventId, organiserId);
		String where = where(eventId, organiserId);

		Map<String, Object> totals = db.queryForMap("""
				SELECT COUNT(*) AS started,
				       COUNT(*) FILTER (WHERE a.redirected) AS redirected,
				       COUNT(*) FILTER (WHERE a.stage = 'PAID') AS paid,
				       COUNT(*) FILTER (WHERE a.stage = 'ABANDONED') AS abandoned,
				       COUNT(*) FILTER (WHERE a.stage IN ('DECLINED', 'FAILED')) AS declined,
				       COALESCE(SUM(a.amount) FILTER (WHERE a.stage = 'ABANDONED'), 0) AS lost
				FROM checkout_attempts a
				""" + where, p);

		long started = num(totals.get("started"));
		long redirected = num(totals.get("redirected"));
		long paid = num(totals.get("paid"));
		long abandoned = num(totals.get("abandoned"));
		long declined = num(totals.get("declined"));

		List<Map<String, Object>> reasons = db.queryForList("""
				SELECT COALESCE(NULLIF(a.failure_reason, ''), 'No reason reported') AS reason, COUNT(*) AS count
				FROM checkout_attempts a
				""" + where + """
				  AND a.stage IN ('DECLINED', 'FAILED')
				GROUP BY 1
				ORDER BY count DESC, reason
				LIMIT 8
				""", p);

		List<Map<String, Object>> channels = db.queryForList("""
				SELECT a.channel, COUNT(*) AS count
				FROM checkout_attempts a
				""" + where + """
				  AND a.stage = 'PAID' AND a.channel IS NOT NULL
				GROUP BY a.channel
				ORDER BY count DESC, a.channel
				""", p);
		for (Map<String, Object> c : channels) {
			c.put("label", CheckoutFunnelRules.channelLabel((String) c.get("channel")));
		}

		Map<String, Long> prefCounts = new LinkedHashMap<>();
		for (String key : CheckoutFunnelRules.PREFERENCES) {
			prefCounts.put(key, 0L);
		}
		for (Map<String, Object> row : db.queryForList("""
				SELECT a.preference, COUNT(*) AS count
				FROM checkout_attempts a
				""" + where + """
				  AND a.preference IS NOT NULL
				GROUP BY a.preference
				""", p)) {
			prefCounts.put((String) row.get("preference"), num(row.get("count")));
		}
		long answers = prefCounts.values().stream().mapToLong(Long::longValue).sum();
		List<Map<String, Object>> preferences = new ArrayList<>();
		for (var e : prefCounts.entrySet()) {
			Map<String, Object> item = new LinkedHashMap<>();
			item.put("id", e.getKey());
			item.put("label", CheckoutFunnelRules.preferenceLabel(e.getKey()));
			item.put("count", e.getValue());
			item.put("pct", CheckoutFunnelRules.pct(e.getValue(), answers));
			preferences.add(item);
		}

		double abandonedPct = CheckoutFunnelRules.pct(abandoned, started);
		boolean callout = CheckoutFunnelRules.considerPayFast(abandonedPct, prefCounts);

		Map<String, Object> out = new LinkedHashMap<>();
		out.put("range", w.label);
		out.put("from", w.fromDate.toString());
		out.put("to", w.toDate.toString());
		out.put("started", started);
		out.put("redirected", redirected);
		out.put("paid", paid);
		out.put("abandoned", abandoned);
		out.put("declined", declined);
		out.put("conversionPct", CheckoutFunnelRules.pct(paid, started));
		out.put("abandonedPct", abandonedPct);
		out.put("declinedPct", CheckoutFunnelRules.pct(declined, started));
		out.put("lostValue", totals.get("lost") == null ? BigDecimal.ZERO : totals.get("lost"));
		out.put("funnel", List.of(
				Map.of("stage", "Started", "count", started),
				Map.of("stage", "Sent to Paystack", "count", redirected),
				Map.of("stage", "Paid", "count", paid)));
		out.put("declineReasons", reasons);
		out.put("channels", channels);
		out.put("preferences", preferences);
		out.put("preferenceAnswers", answers);
		out.put("payFastSignalPct", CheckoutFunnelRules.payFastSignalPct(prefCounts));
		out.put("considerPayFast", callout);
		out.put("events", db.queryForList("""
				SELECT DISTINCT e.id, e.title
				FROM checkout_attempts a JOIN events e ON e.id = a.event_id
				WHERE a.started_at >= :from AND a.started_at < :to
				ORDER BY e.title
				LIMIT 300
				""", new MapSqlParameterSource()
				.addValue("from", Timestamp.from(w.from.toInstant()))
				.addValue("to", Timestamp.from(w.to.toInstant()))));
		out.put("organisers", db.queryForList("""
				SELECT DISTINCT o.id, COALESCE(NULLIF(o.business_name, ''), 'Organiser') AS name
				FROM checkout_attempts a JOIN organizers o ON o.id = a.organizer_id
				WHERE a.started_at >= :from AND a.started_at < :to
				ORDER BY name
				LIMIT 300
				""", new MapSqlParameterSource()
				.addValue("from", Timestamp.from(w.from.toInstant()))
				.addValue("to", Timestamp.from(w.to.toInstant()))));
		return out;
	}

	public String csv(String range, String from, String to, String eventId, String organiserId) {
		Window w = window(range, from, to);
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT a.started_at, a.order_id, e.title AS event, COALESCE(o.business_name, '') AS organiser,
				       a.stage, a.provider, a.channel, a.failure_reason, a.preference, a.amount, a.currency
				FROM checkout_attempts a
				JOIN events e ON e.id = a.event_id
				LEFT JOIN organizers o ON o.id = a.organizer_id
				""" + where(eventId, organiserId) + """
				ORDER BY a.started_at DESC
				LIMIT 10000
				""", params(w, eventId, organiserId));
		StringBuilder sb = new StringBuilder("started_at,order_id,event,organiser,stage,provider,channel,failure_reason,preference,amount,currency\n");
		for (Map<String, Object> r : rows) {
			sb.append(CheckoutFunnelRules.csvCell(r.get("started_at"))).append(',')
					.append(CheckoutFunnelRules.csvCell(r.get("order_id"))).append(',')
					.append(CheckoutFunnelRules.csvCell(r.get("event"))).append(',')
					.append(CheckoutFunnelRules.csvCell(r.get("organiser"))).append(',')
					.append(CheckoutFunnelRules.csvCell(r.get("stage"))).append(',')
					.append(CheckoutFunnelRules.csvCell(r.get("provider"))).append(',')
					.append(CheckoutFunnelRules.csvCell(r.get("channel"))).append(',')
					.append(CheckoutFunnelRules.csvCell(r.get("failure_reason"))).append(',')
					.append(CheckoutFunnelRules.csvCell(r.get("preference"))).append(',')
					.append(CheckoutFunnelRules.csvCell(r.get("amount"))).append(',')
					.append(CheckoutFunnelRules.csvCell(r.get("currency"))).append('\n');
		}
		return sb.toString();
	}

	private String where(String eventId, String organiserId) {
		StringBuilder sb = new StringBuilder(" WHERE a.started_at >= :from AND a.started_at < :to ");
		if (uuid(eventId) != null) {
			sb.append(" AND a.event_id = :event ");
		}
		if (uuid(organiserId) != null) {
			sb.append(" AND a.organizer_id = :org ");
		}
		return sb.toString();
	}

	private MapSqlParameterSource params(Window w, String eventId, String organiserId) {
		MapSqlParameterSource p = new MapSqlParameterSource()
				.addValue("from", Timestamp.from(w.from.toInstant()))
				.addValue("to", Timestamp.from(w.to.toInstant()));
		UUID event = uuid(eventId);
		UUID org = uuid(organiserId);
		if (event != null) {
			p.addValue("event", event);
		}
		if (org != null) {
			p.addValue("org", org);
		}
		return p;
	}

	private static UUID uuid(String raw) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		try {
			return UUID.fromString(raw.trim());
		} catch (IllegalArgumentException e) {
			throw ApiException.bad("Invalid filter");
		}
	}

	private Window window(String range, String from, String to) {
		LocalDate today = LocalDate.now(SAST);
		String label = range == null || range.isBlank() ? "30d" : range;
		LocalDate start;
		LocalDate end = today;
		if ("custom".equals(label) || (from != null && !from.isBlank()) || (to != null && !to.isBlank())) {
			try {
				start = from == null || from.isBlank() ? today.minusDays(29) : LocalDate.parse(from);
				end = to == null || to.isBlank() ? today : LocalDate.parse(to);
			} catch (Exception e) {
				throw ApiException.bad("Use dates as YYYY-MM-DD");
			}
			if (end.isBefore(start)) {
				throw ApiException.bad("The end date must be on or after the start date");
			}
			label = "custom";
		} else if ("7d".equals(label)) {
			start = today.minusDays(6);
		} else if ("90d".equals(label)) {
			start = today.minusDays(89);
		} else {
			label = "30d";
			start = today.minusDays(29);
		}
		OffsetDateTime fromTs = start.atStartOfDay(SAST).toOffsetDateTime();
		OffsetDateTime toTs = end.plusDays(1).atStartOfDay(SAST).toOffsetDateTime();
		return new Window(label, start, end, fromTs.withOffsetSameInstant(ZoneOffset.UTC), toTs.withOffsetSameInstant(ZoneOffset.UTC));
	}

	private static long num(Object v) {
		return v instanceof Number n ? n.longValue() : 0L;
	}

	private record Window(String label, LocalDate fromDate, LocalDate toDate, OffsetDateTime from, OffsetDateTime to) {
	}
}

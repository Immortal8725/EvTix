package za.vula.api.campus;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;
import za.vula.api.domain.User;
import za.vula.api.service.CatalogService;

@Service
public class InsightService {
	private final NamedParameterJdbcTemplate db;
	private final CatalogService catalog;

	public InsightService(NamedParameterJdbcTemplate db, CatalogService catalog) {
		this.db = db;
		this.catalog = catalog;
	}

	/** Per-session register totals for an event the organiser owns. */
	public Map<String, Object> event(User user, UUID eventId) {
		Event e = catalog.owned(user, eventId);
		MapSqlParameterSource p = new MapSqlParameterSource("e", e.getId());
		int registered = db.queryForObject("SELECT COUNT(*) FROM tickets WHERE event_id = :e AND status IN ('valid', 'used')", p, Integer.class);
		List<InsightRules.Point> points = new ArrayList<>();
		for (Map<String, Object> r : db.queryForList("""
				SELECT to_char(s.starts_at AT TIME ZONE 'Africa/Johannesburg', 'YYYY-MM-DD HH24:MI') AS label,
				  (SELECT COUNT(*) FROM attendance a WHERE a.session_id = s.id) AS attended
				FROM event_sessions s WHERE s.event_id = :e AND s.starts_at <= now() ORDER BY s.starts_at
				""", p)) {
			points.add(new InsightRules.Point((String) r.get("label"), registered, ((Number) r.get("attended")).intValue()));
		}
		int repeat = db.queryForObject("""
				SELECT COUNT(*) FROM (SELECT user_id FROM attendance WHERE event_id = :e GROUP BY user_id HAVING COUNT(*) >= 2) x
				""", p, Integer.class);
		return view(points, repeat, registered);
	}

	/** Month-by-month totals across a society's events. Society leads and admins only. */
	public Map<String, Object> society(User user, UUID societyId, boolean admin) {
		MapSqlParameterSource p = new MapSqlParameterSource("s", societyId).addValue("u", user.getId());
		if (!admin && db.queryForObject("SELECT COUNT(*) FROM society_members WHERE society_id = :s AND user_id = :u AND role = 'lead'", p,
				Integer.class) == 0) {
			throw ApiException.forbidden("Only society leads can see these insights");
		}
		List<InsightRules.Point> points = new ArrayList<>();
		for (Map<String, Object> r : db.queryForList("""
				SELECT to_char(date_trunc('month', e.start_date_time AT TIME ZONE 'Africa/Johannesburg'), 'YYYY-MM') AS label,
				  (SELECT COUNT(*) FROM tickets t WHERE t.event_id = ANY(array_agg(e.id)) AND t.status IN ('valid', 'used')) AS registered,
				  (SELECT COUNT(*) FROM attendance a WHERE a.event_id = ANY(array_agg(e.id))) AS attended
				FROM events e WHERE e.society_id = :s AND e.start_date_time <= now() GROUP BY 1 ORDER BY 1
				""", p)) {
			points.add(new InsightRules.Point((String) r.get("label"), ((Number) r.get("registered")).intValue(),
					((Number) r.get("attended")).intValue()));
		}
		int repeat = db.queryForObject("""
				SELECT COUNT(*) FROM (SELECT a.user_id FROM attendance a JOIN events e ON e.id = a.event_id
				  WHERE e.society_id = :s GROUP BY a.user_id HAVING COUNT(DISTINCT a.event_id) >= 2) x
				""", p, Integer.class);
		int registered = points.stream().mapToInt(InsightRules.Point::registered).sum();
		return view(points, repeat, registered);
	}

	private static Map<String, Object> view(List<InsightRules.Point> points, int repeat, int registered) {
		List<Map<String, Object>> rows = new ArrayList<>();
		for (InsightRules.Point pt : points) {
			Map<String, Object> m = new HashMap<>();
			m.put("label", pt.label());
			m.put("attended", InsightRules.safe(pt.attended()));
			m.put("rate", pt.registered() < InsightRules.MIN_GROUP ? null : InsightRules.rate(pt.attended(), pt.registered()));
			rows.add(m);
		}
		Map<String, Object> out = new HashMap<>();
		out.put("points", rows);
		out.put("trend", InsightRules.trend(points));
		out.put("repeatAttendees", InsightRules.safe(repeat));
		out.put("registered", InsightRules.safe(registered));
		out.put("warnings", InsightRules.warnings(points));
		out.put("privacy", "Totals only. Groups under " + InsightRules.MIN_GROUP + " people are hidden.");
		return out;
	}
}

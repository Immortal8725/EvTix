package za.vula.api.assistant;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import za.vula.api.domain.Organizer;
import za.vula.api.common.ApiException;

@Service
public class AssistantService {
	private static final ZoneId SAST = ZoneId.of("Africa/Johannesburg");
	private static final String SYSTEM = "You write short, warm event copy for South African audiences in South African English. "
			+ "Never invent prices, payment methods or performers that weren't given. Plain text only.";
	private final NamedParameterJdbcTemplate db;
	private final LlmProvider llm;

	@Autowired
	public AssistantService(NamedParameterJdbcTemplate db) {
		this(db, LlmProvider.fromEnv());
	}

	AssistantService(NamedParameterJdbcTemplate db, LlmProvider llm) {
		this.db = db;
		this.llm = llm;
	}

	public Map<String, Object> copy(Organizer o, AssistantRules.Draft d) {
		if (d.title() == null || d.title().isBlank()) {
			throw ApiException.bad("Give the event a title first");
		}
		String fallback = AssistantRules.description(d);
		String ai = llm.complete(SYSTEM, "Write a 90-word event description. Title: " + d.title() + ". Category: " + d.category() + ". City: " + d.city()
				+ ". Venue: " + d.venue() + ". When: " + d.when() + ". Line-up: " + d.lineup() + ". Vibe: " + d.vibe() + ".");
		boolean useAi = AssistantRules.acceptable(ai);
		log(o, null, "copy", useAi ? llm.name() : "rules");
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("description", useAi ? ai : fallback);
		out.put("poster", AssistantRules.posterLines(d));
		out.put("engine", useAi ? llm.name() : "rules");
		return out;
	}

	public Map<String, Object> price(Organizer o, String category, String city, boolean student) {
		List<BigDecimal> comps = db.queryForList("""
				SELECT MIN(t.price) FROM events e JOIN ticket_types t ON t.event_id = e.id
				WHERE e.status = 'published' AND lower(e.category) = lower(:c) AND lower(e.city) = lower(:city) AND t.price > 0
				  AND e.start_date_time > NOW() - INTERVAL '365 days'
				GROUP BY e.id LIMIT 200""", new MapSqlParameterSource("c", nz(category)).addValue("city", nz(city)), BigDecimal.class);
		log(o, null, "price", "rules");
		return Map.of("suggestion", AssistantRules.price(comps, student));
	}

	public Map<String, Object> insights(Organizer o, UUID eventId) {
		List<Map<String, Object>> ev = db.queryForList("SELECT id, organizer_id, start_date_time, published_at, created_at, total_capacity, banner_image_url, category FROM events WHERE id = :id",
				new MapSqlParameterSource("id", eventId));
		if (ev.isEmpty()) {
			throw ApiException.notFound("Event not found");
		}
		Map<String, Object> e = ev.get(0);
		if (!o.getId().equals(e.get("organizer_id"))) {
			throw ApiException.forbidden("Not your event");
		}
		MapSqlParameterSource p = new MapSqlParameterSource("id", eventId);
		Map<String, Object> agg = db.queryForMap("""
				SELECT COALESCE(SUM(quantity_sold),0) AS sold, COALESCE(SUM(quantity_total),0) AS cap,
				  COUNT(*) FILTER (WHERE lower(name) LIKE '%early%') AS early FROM ticket_types WHERE event_id = :id""", p);
		int week = db.queryForObject("SELECT COUNT(*) FROM tickets WHERE event_id = :id AND status <> 'cancelled' AND created_at > NOW() - INTERVAL '7 days'", p, Integer.class);
		int referral = db.queryForObject("SELECT COUNT(*) FROM orders WHERE event_id = :id AND status = 'paid' AND (referral_code IS NOT NULL OR tracking_code IS NOT NULL)", p, Integer.class);
		LocalDate today = LocalDate.now(SAST);
		LocalDate since = day(e.get("published_at") != null ? e.get("published_at") : e.get("created_at"), today);
		LocalDate eventDay = day(e.get("start_date_time"), today);
		int cap = ((Number) agg.get("cap")).intValue();
		int configured = ((Number) e.get("total_capacity")).intValue();
		AssistantRules.Forecast f = AssistantRules.forecast(((Number) agg.get("sold")).intValue(), configured > 0 ? configured : cap, since, today, eventDay, week);
		long left = Math.max(0, ChronoUnit.DAYS.between(today, eventDay));
		String cat = String.valueOf(e.get("category")).toLowerCase();
		List<String> tips = AssistantRules.promoTips(f, left, ((Number) agg.get("early")).intValue() > 0, e.get("banner_image_url") != null, referral,
				cat.contains("campus") || cat.contains("student"));
		log(o, eventId, "insights", "rules");
		return Map.of("forecast", f, "daysLeft", left, "tips", tips);
	}

	private void log(Organizer o, UUID eventId, String task, String engine) {
		db.update("INSERT INTO assistant_log (organizer_id, event_id, task, engine) VALUES (:o, :e, :t, :g)",
				new MapSqlParameterSource("o", o.getId()).addValue("e", eventId).addValue("t", task).addValue("g", engine.length() > 30 ? engine.substring(0, 30) : engine));
	}

	private static LocalDate day(Object ts, LocalDate fallback) {
		if (ts instanceof java.sql.Timestamp t) {
			return t.toInstant().atZone(SAST).toLocalDate();
		}
		if (ts instanceof java.time.OffsetDateTime t) {
			return t.atZoneSameInstant(SAST).toLocalDate();
		}
		return fallback;
	}

	private static String nz(String s) {
		return s == null ? "" : s.trim();
	}
}

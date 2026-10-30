package za.vula.api.alerts;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import za.vula.api.domain.Event;
import za.vula.api.domain.User;
import za.vula.api.repo.UserRepo;
import za.vula.api.service.CatalogService;
import za.vula.api.service.NotifyService;

@Service
public class AlertService {
	private static final Logger log = LoggerFactory.getLogger(AlertService.class);
	private final NamedParameterJdbcTemplate db;
	private final NotifyService notify;
	private final UserRepo users;
	private final CatalogService catalog;

	public AlertService(NamedParameterJdbcTemplate db, NotifyService notify, UserRepo users, CatalogService catalog) {
		this.db = db;
		this.notify = notify;
		this.users = users;
		this.catalog = catalog;
	}

	public Map<String, Object> forecast(User user, UUID eventId) {
		Event e = catalog.owned(user, eventId);
		ForecastRules.Forecast f = forecastFor(e.getId());
		return Map.of("forecast", f, "model", "7-day run rate with an 80% range");
	}

	/** The organiser's alert switch plus the alerts already sent for this event (newest first). */
	public Map<String, Object> preferences(User user, UUID eventId) {
		Event e = catalog.owned(user, eventId);
		MapSqlParameterSource p = new MapSqlParameterSource("e", e.getId());
		Boolean on = db.queryForObject("SELECT o.alerts_enabled FROM organizers o JOIN events e ON e.organizer_id = o.id WHERE e.id = :e", p, Boolean.class);
		List<Map<String, Object>> sent = db.queryForList("""
				SELECT kind, channel, body, created_at AS "at" FROM organiser_alerts WHERE event_id = :e ORDER BY created_at DESC LIMIT 20
				""", p);
		return Map.of("enabled", Boolean.TRUE.equals(on), "sent", sent,
				"channels", "WhatsApp once Meta approves the business number, email until then");
	}

	public Map<String, Object> setEnabled(User user, UUID eventId, boolean on) {
		Event e = catalog.owned(user, eventId);
		db.update("UPDATE organizers SET alerts_enabled = :on WHERE id = (SELECT organizer_id FROM events WHERE id = :e)",
				new MapSqlParameterSource("e", e.getId()).addValue("on", on));
		return preferences(user, eventId);
	}

	ForecastRules.Forecast forecastFor(UUID eventId) {
		MapSqlParameterSource p = new MapSqlParameterSource("e", eventId);
		Map<String, Object> cap = db.queryForMap("""
				SELECT COALESCE(SUM(quantity_total), 0) AS cap, COALESCE(SUM(quantity_sold), 0) AS sold,
				  (SELECT start_date_time FROM events WHERE id = :e) AS starts
				FROM ticket_types WHERE event_id = :e
				""", p);
		List<Integer> daily = db.queryForList("""
				SELECT COALESCE(SUM(i.quantity), 0)::int FROM generate_series(
				  (now() AT TIME ZONE 'Africa/Johannesburg')::date - 6, (now() AT TIME ZONE 'Africa/Johannesburg')::date, interval '1 day') d
				LEFT JOIN orders o ON o.event_id = :e AND o.status = 'paid'
				  AND (o.payment_completed_at AT TIME ZONE 'Africa/Johannesburg')::date = d::date
				LEFT JOIN order_items i ON i.order_id = o.id
				WHERE d::date >= (SELECT (MIN(payment_completed_at) AT TIME ZONE 'Africa/Johannesburg')::date FROM orders WHERE event_id = :e AND status = 'paid')
				GROUP BY d ORDER BY d
				""", p, Integer.class);
		OffsetDateTime starts = ((java.sql.Timestamp) cap.get("starts")).toInstant().atOffset(java.time.ZoneOffset.UTC);
		double daysLeft = Duration.between(OffsetDateTime.now(), starts).toMinutes() / 1440.0;
		return ForecastRules.of(daily, ((Number) cap.get("sold")).intValue(), ((Number) cap.get("cap")).intValue(), daysLeft);
	}

	/** Every 10 minutes. Each alert is sent once (unique key) on WhatsApp when the organiser opted in, otherwise by email. */
	@Scheduled(fixedDelayString = "${VULA_ALERTS_INTERVAL_MS:600000}", initialDelay = 180000)
	public void run() {
		List<Map<String, Object>> events = db.queryForList("""
				SELECT e.id, e.title, o.user_id, e.start_date_time FROM events e JOIN organizers o ON o.id = e.organizer_id
				WHERE e.status = 'published' AND o.alerts_enabled AND e.end_date_time > now() AND e.start_date_time < now() + interval '60 days'
				""", new MapSqlParameterSource());
		for (Map<String, Object> ev : events) {
			try {
				check(ev);
			} catch (RuntimeException ex) {
				log.warn("Alert check failed for event {}: {}", ev.get("id"), ex.getMessage());
			}
		}
	}

	private void check(Map<String, Object> ev) {
		UUID id = (UUID) ev.get("id");
		String title = (String) ev.get("title");
		MapSqlParameterSource p = new MapSqlParameterSource("e", id);
		ForecastRules.Forecast f = forecastFor(id);
		Map<String, Object> s = db.queryForMap("SELECT COALESCE(SUM(quantity_sold),0) AS sold, COALESCE(SUM(quantity_total),0) AS cap FROM ticket_types WHERE event_id = :e", p);
		int milestone = AlertRules.milestone(((Number) s.get("sold")).intValue(), ((Number) s.get("cap")).intValue());
		OffsetDateTime starts = ((java.sql.Timestamp) ev.get("start_date_time")).toInstant().atOffset(java.time.ZoneOffset.UTC);
		double daysLeft = Duration.between(OffsetDateTime.now(), starts).toMinutes() / 1440.0;
		boolean slow = AlertRules.slowSales(f, daysLeft);
		Map<String, Object> q = db.queryForMap("""
				SELECT COUNT(*) FILTER (WHERE scanned_at > now() - interval '5 minutes') AS last5,
				  COUNT(*) AS hour, COUNT(*) FILTER (WHERE scanned_at > now() - interval '5 minutes' AND result <> 'valid') AS bad5,
				  (SELECT gate FROM scan_logs WHERE event_id = :e AND scanned_at > now() - interval '5 minutes' GROUP BY gate ORDER BY COUNT(*) DESC LIMIT 1) AS gate
				FROM scan_logs WHERE event_id = :e AND scanned_at > now() - interval '1 hour'
				""", p);
		boolean queue = AlertRules.queueSpike(((Number) q.get("last5")).intValue(), ((Number) q.get("hour")).intValue(), ((Number) q.get("bad5")).intValue());
		User org = users.findById((UUID) ev.get("user_id")).orElse(null);
		if (org == null) return;
		List<String[]> todo = new ArrayList<>();
		if (milestone > 0) todo.add(new String[] {"milestone", String.valueOf(milestone)});
		if (slow) todo.add(new String[] {"slow_sales", "week-" + (int) (daysLeft / 7)});
		if (queue) todo.add(new String[] {"gate_queue", String.valueOf(System.currentTimeMillis() / 1_800_000)}); // at most every 30 min
		for (String[] t : todo) {
			List<String> lines = AlertRules.lines(title, "milestone".equals(t[0]) ? milestone : 0, "slow_sales".equals(t[0]), "gate_queue".equals(t[0]),
					f.summary(), (String) q.get("gate"));
			if (lines.isEmpty()) continue;
			String body = lines.get(0);
			String channel = NotifyService.deliverOnWhatsApp(org) ? "whatsapp" : "email";
			int fresh = db.update("""
					INSERT INTO organiser_alerts (event_id, kind, alert_key, channel, body) VALUES (:e, :k, :key, :c, :b) ON CONFLICT DO NOTHING
					""", p.addValue("k", t[0]).addValue("key", t[1]).addValue("c", channel).addValue("b", body));
			if (fresh == 0) continue;
			if ("whatsapp".equals(channel)) notify.whatsapp(org, "organiser_alert", body);
			else notify.email(org, "organiser_alert", body);
		}
	}
}

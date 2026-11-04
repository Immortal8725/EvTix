package za.vula.api.insights;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;
import za.vula.api.domain.User;
import za.vula.api.security.AuthUser;
import za.vula.api.service.CatalogService;

@Service
public class InsightsService {
	private static final String REJECTED = "('invalid','rejected','wrong_event','revoked','expired','refunded','cancelled')";
	private final NamedParameterJdbcTemplate db;
	private final CatalogService catalog;

	public InsightsService(NamedParameterJdbcTemplate db, CatalogService catalog) {
		this.db = db;
		this.catalog = catalog;
	}

	/** Gate phone check-in, sent on every sync. Only for the event the staff token belongs to. */
	@Transactional
	public Map<String, Object> heartbeat(AuthUser staff, Map<String, Object> body) {
		UUID eventId = staff.eventId();
		if (eventId == null) {
			throw ApiException.forbidden("Sign in to an event first");
		}
		String device = String.valueOf(body.getOrDefault("deviceId", "")).replaceAll("[^A-Za-z0-9_-]", "");
		if (device.isEmpty() || device.length() > 64) {
			throw ApiException.bad("Device id missing");
		}
		int queued = Math.max(0, Math.min(100000, num(body.get("queued"))));
		boolean synced = Boolean.TRUE.equals(body.get("synced"));
		String version = String.valueOf(body.getOrDefault("appVersion", "")).replaceAll("[^0-9.]", "");
		db.update("""
				INSERT INTO gate_devices (event_id, device_id, staff_id, gate, queued, app_version, last_seen_at, last_synced_at)
				VALUES (:e, :d, :s, :g, :q, :v, NOW(), CASE WHEN :sy THEN NOW() END)
				ON CONFLICT (event_id, device_id) DO UPDATE SET staff_id = :s, gate = :g, queued = :q, app_version = :v,
				  last_seen_at = NOW(), last_synced_at = CASE WHEN :sy THEN NOW() ELSE gate_devices.last_synced_at END
				""", new MapSqlParameterSource("e", eventId).addValue("d", device).addValue("s", staff.staffId())
				.addValue("g", staff.gate()).addValue("q", queued).addValue("v", version.isEmpty() ? null : version.substring(0, Math.min(20, version.length())))
				.addValue("sy", synced));
		return Map.of("ok", true, "serverTime", OffsetDateTime.now(ZoneOffset.UTC).toString());
	}

	/** Live door view: scans per gate in 5-minute buckets, rate now, rejects, duplicates, warnings and devices. */
	public Map<String, Object> door(User user, UUID eventId, int minutes) {
		Event e = catalog.owned(user, eventId);
		int win = Math.max(15, Math.min(720, minutes));
		MapSqlParameterSource p = new MapSqlParameterSource("e", e.getId()).addValue("w", win);
		List<Map<String, Object>> buckets = db.queryForList("""
				SELECT COALESCE(NULLIF(gate,''),'Main') AS "gate",
				  to_char(date_bin('5 minutes', scanned_at, TIMESTAMPTZ '2000-01-01') AT TIME ZONE 'Africa/Johannesburg', 'HH24:MI') AS "at",
				  COUNT(*) FILTER (WHERE result IN ('valid','reentry')) AS "admitted",
				  COUNT(*) FILTER (WHERE result = 'duplicate') AS "duplicates",
				  COUNT(*) FILTER (WHERE result IN %s) AS "rejected"
				FROM scan_logs WHERE event_id = :e AND scanned_at > NOW() - make_interval(mins => :w)
				GROUP BY 1, date_bin('5 minutes', scanned_at, TIMESTAMPTZ '2000-01-01'), 2 ORDER BY 1, 2
				""".formatted(REJECTED), p);
		List<Map<String, Object>> gates = new ArrayList<>();
		for (Map<String, Object> g : db.queryForList("""
				SELECT COALESCE(NULLIF(gate,''),'Main') AS "gate",
				  COUNT(*) FILTER (WHERE result IN ('valid','reentry')) AS "admitted",
				  COUNT(*) FILTER (WHERE result = 'duplicate') AS "duplicates",
				  COUNT(*) FILTER (WHERE result IN %s) AS "rejected",
				  COUNT(*) FILTER (WHERE scanned_at > NOW() - INTERVAL '5 minutes') AS "last5",
				  COUNT(*) FILTER (WHERE scanned_at > NOW() - INTERVAL '5 minutes' AND result IN %s) AS "rejected5",
				  COUNT(*) FILTER (WHERE scanned_at > NOW() - INTERVAL '30 minutes') AS "last30",
				  COUNT(*) FILTER (WHERE scanned_at BETWEEN NOW() - INTERVAL '30 minutes' AND NOW() - INTERVAL '5 minutes') AS "before"
				FROM scan_logs WHERE event_id = :e GROUP BY 1 ORDER BY 1
				""".formatted(REJECTED, REJECTED), p)) {
			long last5 = n(g.get("last5"));
			double now = InsightsRules.ratePerMinute(last5, 5);
			double avg = InsightsRules.ratePerMinute(n(g.get("last30")), 30);
			Map<String, Object> row = new LinkedHashMap<>(g);
			row.put("ratePerMin", now);
			row.put("warning", InsightsRules.queueWarning(now, avg, last5, n(g.get("rejected5")), n(g.get("before"))));
			gates.add(row);
		}
		long totalNow = gates.stream().mapToLong(g -> n(g.get("last5"))).sum();
		Map<String, Object> out = new HashMap<>();
		out.put("gates", gates);
		out.put("buckets", buckets);
		out.put("ratePerMin", InsightsRules.ratePerMinute(totalNow, 5));
		out.put("devices", devices(e.getId()));
		out.put("windowMinutes", win);
		out.put("serverTime", OffsetDateTime.now(ZoneOffset.UTC).toString());
		return out;
	}

	List<Map<String, Object>> devices(UUID eventId) {
		OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
		List<Map<String, Object>> out = new ArrayList<>();
		for (Map<String, Object> d : db.queryForList("""
				SELECT g.device_id AS "deviceId", COALESCE(NULLIF(g.gate,''),'Main') AS "gate", g.queued, g.app_version AS "appVersion",
				  g.last_seen_at AS "lastSeenAt", g.last_synced_at AS "lastSyncedAt", s.phone AS "staffPhone"
				FROM gate_devices g LEFT JOIN staff s ON s.id = g.staff_id
				WHERE g.event_id = :e ORDER BY g.last_seen_at DESC LIMIT 100
				""", Map.of("e", eventId))) {
			Map<String, Object> row = new LinkedHashMap<>(d);
			row.put("staffPhone", InsightsRules.maskPhone((String) d.get("staffPhone")));
			row.put("online", InsightsRules.online(odt(d.get("lastSeenAt")), now));
			out.add(row);
		}
		return out;
	}

	/** No-shows per ticket type for this event, plus the organiser's past events as history. */
	/** Distinct paying buyers by the city and province on their profile, bucketed so no small group can be singled out. */
	public Map<String, Object> buyerOrigins(User user, UUID eventId) {
		Event e = catalog.owned(user, eventId);
		List<BuyerOriginRules.Row> rows = new ArrayList<>();
		for (Map<String, Object> r : db.queryForList("""
				SELECT u.city AS city, u.province AS province, COUNT(DISTINCT u.id) AS buyers
				FROM orders o JOIN users u ON u.id = o.user_id
				WHERE o.event_id = :e AND o.status = 'paid'
				GROUP BY u.city, u.province
				""", new MapSqlParameterSource("e", e.getId()))) {
			rows.add(new BuyerOriginRules.Row((String) r.get("city"), (String) r.get("province"), n(r.get("buyers"))));
		}
		int min = BuyerOriginRules.min(System.getenv("VULA_ORIGIN_MIN_BUCKET"));
		List<BuyerOriginRules.Bucket> shown = BuyerOriginRules.buckets(rows, min);
		long total = rows.stream().mapToLong(BuyerOriginRules.Row::buyers).sum();
		Map<String, Object> out = new java.util.LinkedHashMap<>();
		out.put("minBucket", min);
		out.put("buckets", shown);
		// The total itself is only shown when it is big enough not to identify anyone.
		out.put("buyers", total >= min ? total : 0);
		out.put("someHidden", BuyerOriginRules.hidden(rows, shown) > 0);
		return out;
	}

	public Map<String, Object> noShows(User user, UUID eventId) {
		Event e = catalog.owned(user, eventId);
		MapSqlParameterSource p = new MapSqlParameterSource("e", e.getId()).addValue("o", e.getOrganizerId());
		List<Map<String, Object>> types = new ArrayList<>();
		for (Map<String, Object> r : db.queryForList("""
				SELECT tt.name AS "ticketType", COUNT(t.id) AS "sold",
				  COUNT(t.id) FILTER (WHERE t.status = 'used' OR t.scan_count > 0) AS "arrived"
				FROM ticket_types tt LEFT JOIN tickets t ON t.ticket_type_id = tt.id AND t.status IN ('valid','used')
				WHERE tt.event_id = :e GROUP BY tt.id, tt.name, tt.sort_order ORDER BY tt.sort_order, tt.name
				""", p)) {
			types.add(withRate(r));
		}
		List<Map<String, Object>> history = new ArrayList<>();
		for (Map<String, Object> r : db.queryForList("""
				SELECT ev.id AS "eventId", ev.title, ev.start_date_time AS "startDateTime", COUNT(t.id) AS "sold",
				  COUNT(t.id) FILTER (WHERE t.status = 'used' OR t.scan_count > 0) AS "arrived"
				FROM events ev JOIN tickets t ON t.event_id = ev.id AND t.status IN ('valid','used')
				WHERE ev.organizer_id = :o AND ev.end_date_time < NOW()
				GROUP BY ev.id ORDER BY ev.start_date_time DESC LIMIT 12
				""", p)) {
			history.add(withRate(r));
		}
		long sold = types.stream().mapToLong(t -> n(t.get("sold"))).sum();
		long arrived = types.stream().mapToLong(t -> n(t.get("arrived"))).sum();
		return Map.of("ticketTypes", types, "history", history, "sold", sold, "arrived", arrived,
				"noShowRate", InsightsRules.percent(sold - arrived, sold));
	}

	private static Map<String, Object> withRate(Map<String, Object> r) {
		Map<String, Object> m = new LinkedHashMap<>(r);
		long sold = n(r.get("sold"));
		long arrived = n(r.get("arrived"));
		m.put("noShows", sold - arrived);
		m.put("noShowRate", InsightsRules.percent(sold - arrived, sold));
		return m;
	}

	/** Crew performance: scans, rejects and active time per staff member. */
	public List<Map<String, Object>> crew(User user, UUID eventId) {
		Event e = catalog.owned(user, eventId);
		Map<Object, List<OffsetDateTime>> times = new HashMap<>();
		db.query("SELECT staff_id, scanned_at FROM scan_logs WHERE event_id = :e AND staff_id IS NOT NULL ORDER BY staff_id, scanned_at",
				Map.of("e", e.getId()), rs -> {
					times.computeIfAbsent(rs.getObject(1), k -> new ArrayList<>()).add(rs.getObject(2, OffsetDateTime.class));
				});
		List<Map<String, Object>> out = new ArrayList<>();
		for (Map<String, Object> r : db.queryForList("""
				SELECT s.id AS "staffId", s.phone, s.role, COALESCE(NULLIF(s.gate,''),'Main') AS "gate",
				  COUNT(l.id) AS "scans",
				  COUNT(l.id) FILTER (WHERE l.result IN ('valid','reentry')) AS "admitted",
				  COUNT(l.id) FILTER (WHERE l.result = 'duplicate') AS "duplicates",
				  COUNT(l.id) FILTER (WHERE l.result IN %s) AS "rejected",
				  MIN(l.scanned_at) AS "firstScan", MAX(l.scanned_at) AS "lastScan"
				FROM staff s LEFT JOIN scan_logs l ON l.staff_id = s.id AND l.event_id = :e
				WHERE s.event_id = :e GROUP BY s.id ORDER BY 5 DESC
				""".formatted(REJECTED), Map.of("e", e.getId()))) {
			Map<String, Object> m = new LinkedHashMap<>(r);
			m.put("phone", InsightsRules.maskPhone((String) r.get("phone")));
			long active = InsightsRules.activeMinutes(times.getOrDefault(r.get("staffId"), List.of()));
			m.put("activeMinutes", active);
			m.put("scansPerHour", active > 0 ? Math.round(n(r.get("scans")) * 60.0 / active) : 0);
			m.put("rejectRate", InsightsRules.percent(n(r.get("rejected")), n(r.get("scans"))));
			out.add(m);
		}
		return out;
	}

	/** Sales or attendee export as CSV (opens in Excel). Every export is written to the audit log first. */
	@Transactional
	public String export(User user, UUID eventId, String kind, boolean fullContacts, String ip) {
		Event e = catalog.owned(user, eventId);
		List<Map<String, Object>> rows;
		String header;
		if ("sales".equals(kind)) {
			header = "order_id,paid_at_sast,status,channel,ticket_type,quantity,unit_price,line_total,order_fee,source";
			rows = db.queryForList("""
					SELECT o.id, to_char(o.payment_completed_at AT TIME ZONE 'Africa/Johannesburg','YYYY-MM-DD HH24:MI') AS paid,
					  o.status, o.channel, tt.name, i.quantity, i.unit_price, i.total_price, o.platform_fee, COALESCE(o.utm_source,'direct') AS src
					FROM orders o JOIN order_items i ON i.order_id = o.id LEFT JOIN ticket_types tt ON tt.id = i.ticket_type_id
					WHERE o.event_id = :e AND o.status IN ('paid','refunded','door_cash') ORDER BY o.payment_completed_at
					""", Map.of("e", e.getId()));
		} else if ("attendees".equals(kind)) {
			header = "booking_reference,first_name,last_name,phone,email,ticket_type,status,checked_in_sast,gate";
			rows = db.queryForList("""
					SELECT t.booking_reference, u.first_name, u.last_name, u.phone, u.email, tt.name, t.status,
					  to_char(t.last_scanned_at AT TIME ZONE 'Africa/Johannesburg','YYYY-MM-DD HH24:MI') AS checked, t.last_scanned_gate
					FROM tickets t LEFT JOIN users u ON u.id = t.user_id LEFT JOIN ticket_types tt ON tt.id = t.ticket_type_id
					WHERE t.event_id = :e AND t.status IN ('valid','used') ORDER BY u.last_name, u.first_name
					""", Map.of("e", e.getId()));
		} else {
			throw ApiException.bad("Choose sales or attendees");
		}
		db.update("INSERT INTO export_audit (user_id, organizer_id, event_id, kind, row_count, ip) VALUES (:u, :o, :e, :k, :n, :ip)",
				new MapSqlParameterSource("u", user.getId()).addValue("o", e.getOrganizerId()).addValue("e", e.getId())
						.addValue("k", kind + (fullContacts && "attendees".equals(kind) ? "_full" : "")).addValue("n", rows.size())
						.addValue("ip", ip == null ? null : ip.substring(0, Math.min(64, ip.length()))));
		StringBuilder b = new StringBuilder("\uFEFF").append(header).append("\r\n");
		for (Map<String, Object> r : rows) {
			List<Object> cells = new ArrayList<>(r.values());
			if ("attendees".equals(kind) && !fullContacts) {
				cells.set(3, InsightsRules.maskPhone((String) cells.get(3)));
				cells.set(4, maskEmail((String) cells.get(4)));
			}
			for (int i = 0; i < cells.size(); i++) {
				b.append(i == 0 ? "" : ",").append(InsightsRules.csv(cells.get(i)));
			}
			b.append("\r\n");
		}
		return b.toString();
	}

	static String maskEmail(String email) {
		if (email == null || !email.contains("@")) {
			return email == null ? "" : "***";
		}
		int at = email.indexOf('@');
		return email.charAt(0) + "***" + email.substring(at);
	}

	public List<Map<String, Object>> exportLog(User user, UUID eventId) {
		Event e = catalog.owned(user, eventId);
		return db.queryForList("""
				SELECT a.kind, a.row_count AS "rows", a.created_at AS "at", COALESCE(u.first_name,'') || ' ' || COALESCE(u.last_name,'') AS "by"
				FROM export_audit a LEFT JOIN users u ON u.id = a.user_id WHERE a.event_id = :e ORDER BY a.created_at DESC LIMIT 50
				""", Map.of("e", e.getId()));
	}

	public Map<String, Object> retention(User user) {
		var o = catalog.requireOrganizer(user);
		Integer d = db.queryForObject("SELECT data_retention_days FROM organizers WHERE id = :o", Map.of("o", o.getId()), Integer.class);
		return Map.of("days", d == null ? 365 : d, "min", InsightsRules.MIN_RETENTION_DAYS, "max", InsightsRules.MAX_RETENTION_DAYS);
	}

	@Transactional
	public Map<String, Object> setRetention(User user, Object days) {
		var o = catalog.requireOrganizer(user);
		int d = InsightsRules.retention(days);
		db.update("UPDATE organizers SET data_retention_days = :d WHERE id = :o", new MapSqlParameterSource("d", d).addValue("o", o.getId()));
		return retention(user);
	}

	/** Nightly at 03:15 SAST: drop scan logs and Gate device rows for events that ended longer ago than the organiser keeps data. */
	@Scheduled(cron = "0 15 3 * * *", zone = "Africa/Johannesburg")
	@Transactional
	public void purge() {
		String old = "SELECT ev.id FROM events ev JOIN organizers o ON o.id = ev.organizer_id "
				+ "WHERE ev.end_date_time < NOW() - make_interval(days => o.data_retention_days)";
		db.update("DELETE FROM scan_logs WHERE event_id IN (" + old + ")", Map.of());
		db.update("DELETE FROM gate_devices WHERE event_id IN (" + old + ")", Map.of());
	}

	private static long n(Object o) {
		return o == null ? 0 : ((Number) o).longValue();
	}

	private static int num(Object o) {
		try {
			return o == null ? 0 : Integer.parseInt(o.toString());
		} catch (NumberFormatException e) {
			return 0;
		}
	}

	private static OffsetDateTime odt(Object o) {
		if (o instanceof OffsetDateTime t) {
			return t;
		}
		if (o instanceof java.sql.Timestamp t) {
			return t.toInstant().atOffset(ZoneOffset.UTC);
		}
		return null;
	}
}

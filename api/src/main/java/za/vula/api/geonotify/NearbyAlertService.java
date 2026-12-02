package za.vula.api.geonotify;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.campus.ActivityMatch;
import za.vula.api.campus.CampusAccess;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;
import za.vula.api.geonotify.NearbyAlertRules.Area;
import za.vula.api.geonotify.NearbyAlertRules.Line;
import za.vula.api.geonotify.NearbyAlertRules.Reason;
import za.vula.api.service.NotifyService;
import za.vula.api.campus.CityCentroids;

/**
 * "When you change position, get notifications based on location and what you affiliate with."
 * The phone or browser reports a coarse position; if it is a new area we send one digest of upcoming events there
 * that match the buyer's follows, societies, ticked categories, campus activities and past ticket categories.
 */
@Service
public class NearbyAlertService {
	private static final Logger log = LoggerFactory.getLogger(NearbyAlertService.class);
	public static final String CONSENT_TEXT = "Azantix keeps only a rough area (the nearest town and a 5 km square) and when it"
			+ " last changed, so we can tell you about events near you from organisers, artists, venues and societies you follow"
			+ " and categories you like. We never keep a trail of where you have been: each new area replaces the last."
			+ " At most one message per new area and three a day. Switch it off or delete your area any time.";
	private final NamedParameterJdbcTemplate db;
	private final NotifyService notify;
	private final PushService push;

	public NearbyAlertService(NamedParameterJdbcTemplate db, NotifyService notify, PushService push) {
		this.db = db;
		this.notify = notify;
		this.push = push;
	}

	private static MapSqlParameterSource p() {
		return new MapSqlParameterSource();
	}

	private Map<String, Object> row(UUID userId) {
		List<Map<String, Object>> rows = db.queryForList("SELECT * FROM nearby_alert_prefs WHERE user_id = :u", p().addValue("u", userId));
		return rows.isEmpty() ? null : rows.get(0);
	}

	public Map<String, Object> settings(User user) {
		Map<String, Object> r = row(user.getId());
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("enabled", r != null && Boolean.TRUE.equals(r.get("enabled")));
		out.put("radiusKm", r == null ? NearbyAlertRules.DEFAULT_RADIUS_KM : ((Number) r.get("radius_km")).intValue());
		String cats = r == null ? "" : (String) r.get("categories");
		out.put("categories", cats == null || cats.isBlank() ? List.of() : List.of(cats.split(",")));
		Map<String, Object> area = null;
		if (r != null && r.get("area_cell_lat") != null) {
			area = new LinkedHashMap<>();
			String city = (String) r.get("area_city");
			area.put("label", new Area(city, 0, 0).label());
			area.put("changedAt", iso(r.get("area_changed_at")));
		}
		out.put("area", area);
		out.put("consentAt", r == null ? null : iso(r.get("consent_at")));
		out.put("pushReady", push.configured());
		out.put("categoryChoices", NearbyAlertRules.CATEGORIES);
		out.put("consentText", CONSENT_TEXT);
		out.put("limits", Map.of("perAreaChange", 1, "perDay", NearbyAlertRules.MAX_DIGESTS_PER_DAY,
				"eventsPerMessage", NearbyAlertRules.MAX_EVENTS_PER_DIGEST));
		return out;
	}

	@Transactional
	public Map<String, Object> save(User user, Map<String, Object> body) {
		boolean enabled = body != null && Boolean.parseBoolean(String.valueOf(body.get("enabled")));
		// Fields left out keep their saved value, so "switch off" does not wipe the radius or categories.
		Map<String, Object> old = row(user.getId());
		Object rawKm = body != null && body.containsKey("radiusKm") ? body.get("radiusKm") : old == null ? null : old.get("radius_km");
		Object rawCats = body != null && body.containsKey("categories") ? body.get("categories") : old == null ? null : old.get("categories");
		int km;
		try {
			km = NearbyAlertRules.radiusKm(rawKm);
		} catch (IllegalArgumentException e) {
			throw ApiException.bad(e.getMessage());
		}
		String cats = NearbyAlertRules.categories(rawCats);
		db.update("INSERT INTO nearby_alert_prefs(user_id, enabled, radius_km, categories, consent_at, updated_at)"
				+ " VALUES (:u, :on, :km, :c, CASE WHEN :on THEN now() END, now())"
				+ " ON CONFLICT (user_id) DO UPDATE SET enabled = :on, radius_km = :km, categories = :c, updated_at = now(),"
				+ " consent_at = CASE WHEN :on THEN coalesce(nearby_alert_prefs.consent_at, now()) END",
				p().addValue("u", user.getId()).addValue("on", enabled).addValue("km", km).addValue("c", cats.isEmpty() ? null : cats));
		if (!enabled) clearArea(user.getId());
		return settings(user);
	}

	/** Switching off forgets the area at once. */
	private void clearArea(UUID userId) {
		db.update("UPDATE nearby_alert_prefs SET area_city = NULL, area_cell_lat = NULL, area_cell_lng = NULL, area_changed_at = NULL,"
				+ " last_digest_at = NULL WHERE user_id = :u", p().addValue("u", userId));
	}

	/** Delete everything this feature holds about the person: settings, area, dedupe list, cap counter, push tokens. */
	@Transactional
	public Map<String, Object> deleteAll(User user) {
		MapSqlParameterSource u = p().addValue("u", user.getId());
		db.update("DELETE FROM nearby_alert_sent WHERE user_id = :u", u);
		db.update("DELETE FROM nearby_alert_digests WHERE user_id = :u", u);
		db.update("DELETE FROM nearby_alert_prefs WHERE user_id = :u", u);
		db.update("DELETE FROM push_tokens WHERE user_id = :u", u);
		return Map.of("deleted", true);
	}

	/**
	 * The phone or browser reports where it is. Only the coarse area is kept. Returns whether this was a new area and
	 * whether a digest went out (with the reason when not).
	 */
	@Transactional
	public Map<String, Object> report(User user, Map<String, Object> body) {
		Map<String, Object> r = row(user.getId());
		Map<String, Object> out = new LinkedHashMap<>();
		if (r == null || !Boolean.TRUE.equals(r.get("enabled"))) {
			// Not opted in: nothing is read or stored.
			out.put("enabled", false);
			return out;
		}
		Area next = area(body);
		if (next == null) throw ApiException.bad("Send a position (lat, lng) or a known South African town");
		Area previous = r.get("area_cell_lat") == null ? null
				: new Area((String) r.get("area_city"), ((Number) r.get("area_cell_lat")).doubleValue(), ((Number) r.get("area_cell_lng")).doubleValue());
		boolean moved = NearbyAlertRules.movedTo(previous, next);
		boolean same = previous != null && !moved;
		out.put("enabled", true);
		out.put("area", next.label());
		out.put("moved", moved);
		if (same) {
			out.put("digest", Map.of("sent", false, "reason", "same_area"));
			return out;
		}
		db.update("UPDATE nearby_alert_prefs SET area_city = :c, area_cell_lat = :la, area_cell_lng = :ln, area_changed_at = now(),"
				+ " updated_at = now() WHERE user_id = :u",
				p().addValue("u", user.getId()).addValue("c", next.city()).addValue("la", BigDecimal.valueOf(next.cellLat()))
						.addValue("ln", BigDecimal.valueOf(next.cellLng())));
		if (!moved) {
			out.put("digest", Map.of("sent", false, "reason", "first_area"));
			return out;
		}
		out.put("digest", digest(user, next, ((Number) r.get("radius_km")).intValue(), (String) r.get("categories")));
		return out;
	}

	static Area area(Map<String, Object> body) {
		if (body == null) return null;
		Double lat = num(body.get("lat")), lng = num(body.get("lng"));
		if (NearbyAlertRules.validPoint(lat, lng)) return NearbyAlertRules.coarse(lat, lng);
		Object city = body.get("city");
		return city == null ? null : NearbyAlertRules.fromCity(String.valueOf(city));
	}

	private static Double num(Object v) {
		if (v == null) return null;
		try {
			return Double.parseDouble(String.valueOf(v));
		} catch (NumberFormatException e) {
			return null;
		}
	}

	private Map<String, Object> digest(User user, Area area, int radiusKm, String ticked) {
		if (!user.isActive() || !NearbyAlertRules.eligibleRole(user.getRole())) return Map.of("sent", false, "reason", "not_a_buyer");
		MapSqlParameterSource u = p().addValue("u", user.getId());
		Long today = db.queryForObject("SELECT count(*) FROM nearby_alert_digests WHERE user_id = :u AND sent_at > now() - interval '24 hours'", u, Long.class);
		Map<String, Object> r = row(user.getId());
		if (!NearbyAlertRules.allowDigest(odt(r.get("area_changed_at")), odt(r.get("last_digest_at")), today == null ? 0 : today)) {
			return Map.of("sent", false, "reason", "rate_limited");
		}
		List<Match> lines = matches(user, area, radiusKm, ticked);
		if (lines.isEmpty()) return Map.of("sent", false, "reason", "no_matches");
		// Claim the digest for this area change first, so two reports at once never send two.
		int claimed = db.update("UPDATE nearby_alert_prefs SET last_digest_at = now() WHERE user_id = :u"
				+ " AND (last_digest_at IS NULL OR last_digest_at < area_changed_at)", u);
		if (claimed == 0) return Map.of("sent", false, "reason", "rate_limited");
		List<Line> fresh = new ArrayList<>();
		for (Match m : lines) {
			int ins = db.update("INSERT INTO nearby_alert_sent(user_id, event_id) VALUES (:u, :e) ON CONFLICT DO NOTHING",
					p().addValue("u", user.getId()).addValue("e", m.eventId()));
			if (ins == 1) fresh.add(m.line());
			if (fresh.size() == NearbyAlertRules.MAX_EVENTS_PER_DIGEST) break;
		}
		if (fresh.isEmpty()) return Map.of("sent", false, "reason", "no_matches");
		db.update("INSERT INTO nearby_alert_digests(user_id, event_count) VALUES (:u, :n)", u.addValue("n", fresh.size()));
		String title = NearbyAlertRules.title(area, fresh.size());
		notify.inApp(user, NearbyAlertRules.TEMPLATE, title + "\n" + NearbyAlertRules.body(area, fresh));
		int pushed = 0;
		try {
			pushed = push.send(user.getId(), title, NearbyAlertRules.pushText(fresh), "/account/notifications");
		} catch (RuntimeException e) {
			log.warn("Nearby push skipped: {}", e.getClass().getSimpleName());
		}
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("sent", true);
		m.put("count", fresh.size());
		m.put("title", title);
		m.put("pushed", pushed);
		return m;
	}

	/**
	 * Upcoming published events in the radius that match at least one thing the buyer follows or likes, best reason
	 * first. Campus-only events are filtered here on the server with the same rule as the event page. Events already
	 * sent, already bought, or run by the buyer themself are left out.
	 */
	public record Match(UUID eventId, Line line) {}

	List<Match> matches(User user, Area area, int radiusKm, String ticked) {
		var box = za.vula.api.common.GeoRadius.box(area.cellLat(), area.cellLng(), radiusKm);
		List<String> towns = CityCentroids.namesWithin(area.cellLat(), area.cellLng(), radiusKm);
		if (area.city() != null && !towns.contains(area.city())) towns.add(area.city());
		if (towns.isEmpty()) towns.add("-");
		MapSqlParameterSource ps = p().addValue("u", user.getId()).addValue("towns", towns)
				.addValue("minLat", box.minLat()).addValue("maxLat", box.maxLat()).addValue("minLng", box.minLng()).addValue("maxLng", box.maxLng())
				.addValue("days", NearbyAlertRules.LOOKAHEAD_DAYS);
		String sql = "SELECT e.id, e.slug, e.title, e.city, e.venue_name, e.start_date_time, e.lat, e.lng, e.category, e.activity,"
				+ " coalesce(e.student_gated, false) AS gated, e.campus, e.listing_type, e.external_ticket_label,"
				+ " EXISTS (SELECT 1 FROM event_interests i WHERE i.event_id = e.id AND i.user_id = :u) AS r_interested,"
				+ " EXISTS (SELECT 1 FROM event_artists ea JOIN profile_follows f ON f.kind = 'artist' AND f.profile_id = ea.artist_id"
				+ "   WHERE ea.event_id = e.id AND f.user_id = :u) AS r_artist,"
				+ " EXISTS (SELECT 1 FROM organizer_follows f WHERE f.organizer_id = e.organizer_id AND f.user_id = :u) AS r_organiser,"
				+ " (e.society_id IS NOT NULL AND EXISTS (SELECT 1 FROM society_members m WHERE m.society_id = e.society_id AND m.user_id = :u)) AS r_society,"
				+ " EXISTS (SELECT 1 FROM venues v JOIN profile_follows f ON f.kind = 'venue' AND f.profile_id = v.id"
				+ "   WHERE v.slug = e.venue_slug AND f.user_id = :u) AS r_venue,"
				+ " (e.category IS NOT NULL AND e.category IN (SELECT DISTINCT pe.category FROM orders o JOIN events pe ON pe.id = o.event_id"
				+ "   WHERE o.user_id = :u AND o.status = 'paid' AND pe.category IS NOT NULL)) AS r_past"
				+ " FROM events e LEFT JOIN organizers og ON og.id = e.organizer_id"
				+ " WHERE e.status = 'published' AND e.cancelled_at IS NULL"
				+ " AND e.start_date_time > now() AND e.start_date_time < now() + make_interval(days => :days)"
				+ " AND ((e.lat IS NOT NULL AND e.lat BETWEEN :minLat AND :maxLat AND e.lng BETWEEN :minLng AND :maxLng)"
				+ "   OR (e.lat IS NULL AND lower(trim(e.city)) IN (:towns)))"
				+ " AND (og.user_id IS NULL OR og.user_id <> :u)"
				+ " AND NOT EXISTS (SELECT 1 FROM nearby_alert_sent s WHERE s.event_id = e.id AND s.user_id = :u)"
				+ " AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.event_id = e.id AND o.user_id = :u AND o.status = 'paid')"
				+ " ORDER BY e.start_date_time LIMIT 400";
		List<Ranked> ranked = new ArrayList<>();
		for (Map<String, Object> e : db.queryForList(sql, ps)) {
			Double lat = e.get("lat") == null ? null : ((Number) e.get("lat")).doubleValue();
			Double lng = e.get("lng") == null ? null : ((Number) e.get("lng")).doubleValue();
			if (!NearbyAlertRules.inRadius(area, radiusKm, lat, lng, (String) e.get("city"))) continue;
			boolean gated = Boolean.TRUE.equals(e.get("gated"));
			if (!CampusAccess.visible(gated, (String) e.get("campus"), user.isCampusVerified(), user.getCampus())) continue;
			Reason reason = reason(e, ticked, user.getAffiliations());
			if (reason == null) continue;
			OffsetDateTime start = odt(e.get("start_date_time"));
			String slug = (String) e.get("slug");
			ranked.add(new Ranked((UUID) e.get("id"), new Line((String) e.get("title"), start, (String) e.get("venue_name"), slug,
					"external".equals(e.get("listing_type")), (String) e.get("external_ticket_label"), reason), start));
		}
		ranked.sort(Comparator.<Ranked>comparingInt(x -> x.line().reason().rank).thenComparing(Ranked::start,
				Comparator.nullsLast(Comparator.naturalOrder())));
		List<Match> out = new ArrayList<>();
		for (Ranked x : ranked) out.add(new Match(x.id(), x.line()));
		return out;
	}

	private record Ranked(UUID id, Line line, OffsetDateTime start) {}

	static Reason reason(Map<String, Object> e, String ticked, String affiliations) {
		if (Boolean.TRUE.equals(e.get("r_interested"))) return Reason.INTERESTED;
		if (Boolean.TRUE.equals(e.get("r_artist"))) return Reason.ARTIST;
		if (Boolean.TRUE.equals(e.get("r_organiser"))) return Reason.ORGANISER;
		if (Boolean.TRUE.equals(e.get("r_society"))) return Reason.SOCIETY;
		if (Boolean.TRUE.equals(e.get("r_venue"))) return Reason.VENUE;
		if (ActivityMatch.matches((String) e.get("activity"), affiliations)) return Reason.ACTIVITY;
		if (NearbyAlertRules.categoryTicked((String) e.get("category"), ticked)) return Reason.CATEGORY;
		if (Boolean.TRUE.equals(e.get("r_past"))) return Reason.PAST_CATEGORY;
		return null;
	}

	/** Housekeeping: forget dedupe rows for events that are over and cap rows older than two days. */
	public void prune() {
		db.update("DELETE FROM nearby_alert_sent s USING events e WHERE e.id = s.event_id AND e.start_date_time < now() - interval '1 day'", p());
		db.update("DELETE FROM nearby_alert_digests WHERE sent_at < now() - interval '2 days'", p());
	}

	static OffsetDateTime odt(Object o) {
		if (o instanceof Timestamp t) return t.toInstant().atOffset(ZoneOffset.UTC);
		if (o instanceof OffsetDateTime d) return d;
		return o == null ? null : OffsetDateTime.parse(o.toString());
	}

	static String iso(Object o) {
		OffsetDateTime t = odt(o);
		return t == null ? null : t.toString();
	}
}

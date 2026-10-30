package za.vula.api.growth;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;
import za.vula.api.domain.Organizer;
import za.vula.api.domain.User;
import za.vula.api.repo.UserRepo;
import za.vula.api.service.CatalogService;
import za.vula.api.service.NotifyService;

@Service("organiserGrowthService")
public class GrowthService {
	private final NamedParameterJdbcTemplate db;
	private final CatalogService catalog;
	private final NotifyService notify;
	private final UserRepo users;

	public GrowthService(NamedParameterJdbcTemplate db, CatalogService catalog, NotifyService notify, UserRepo users) {
		this.db = db;
		this.catalog = catalog;
		this.notify = notify;
		this.users = users;
	}

	/** The buyer tags their own order with where they came from. First touch wins: a set source is never overwritten. */
	@Transactional
	public Map<String, Object> source(User user, UUID orderId, Map<String, Object> body) {
		String src = GrowthRules.utm(str(body.get("utmSource")), 60);
		int n = db.update("""
				UPDATE orders SET utm_source = :s, utm_medium = :m, utm_campaign = :c
				WHERE id = :id AND user_id = :u AND utm_source IS NULL
				""", new MapSqlParameterSource().addValue("s", src).addValue("m", GrowthRules.utm(str(body.get("utmMedium")), 60))
				.addValue("c", GrowthRules.utm(str(body.get("utmCampaign")), 80)).addValue("id", orderId).addValue("u", user.getId()));
		return Map.of("saved", n > 0, "source", GrowthRules.sourceLabel(src));
	}

	/** Reports for one event the organiser owns: sales by day (SAST), sources, and repeat buyers across their events. */
	public Map<String, Object> report(User user, UUID eventId) {
		Event e = catalog.owned(user, eventId);
		MapSqlParameterSource p = new MapSqlParameterSource().addValue("e", e.getId()).addValue("o", e.getOrganizerId());
		List<Map<String, Object>> byDay = db.queryForList("""
				SELECT to_char((o.payment_completed_at AT TIME ZONE 'Africa/Johannesburg')::date, 'YYYY-MM-DD') AS "day",
				  COUNT(DISTINCT o.id) AS "orders", COALESCE(SUM(i.quantity), 0) AS "tickets", COALESCE(SUM(i.total_price), 0) AS "revenue"
				FROM orders o JOIN order_items i ON i.order_id = o.id
				WHERE o.event_id = :e AND o.status = 'paid' AND o.payment_completed_at IS NOT NULL
				GROUP BY 1 ORDER BY 1
				""", p);
		List<Map<String, Object>> sources = db.queryForList("""
				SELECT COALESCE(o.utm_source, 'direct') AS "source", COUNT(*) AS "orders", COALESCE(SUM(o.subtotal), 0) AS "revenue"
				FROM orders o WHERE o.event_id = :e AND o.status = 'paid'
				GROUP BY 1 ORDER BY 2 DESC LIMIT 20
				""", p);
		Map<String, Object> repeat = db.queryForMap("""
				WITH b AS (
				  SELECT o.user_id, COUNT(DISTINCT o.event_id) AS events
				  FROM orders o JOIN events ev ON ev.id = o.event_id
				  WHERE ev.organizer_id = :o AND o.status = 'paid'
				    AND o.user_id IN (SELECT user_id FROM orders WHERE event_id = :e AND status = 'paid')
				  GROUP BY o.user_id)
				SELECT COUNT(*) AS "buyers", COUNT(*) FILTER (WHERE events > 1) AS "repeat" FROM b
				""", p);
		long buyers = ((Number) repeat.get("buyers")).longValue();
		long rep = ((Number) repeat.get("repeat")).longValue();
		Map<String, Object> out = new HashMap<>();
		out.put("salesByDay", byDay);
		out.put("sources", sources);
		out.put("buyers", buyers);
		out.put("repeatBuyers", rep);
		out.put("repeatShare", buyers == 0 ? 0 : Math.round(rep * 1000.0 / buyers) / 10.0);
		return out;
	}

	private Organizer organiser(User user) {
		return catalog.requireOrganizer(user);
	}

	/** People who said yes to this organiser on this channel. Nobody else ever gets a campaign. */
	public Map<String, Object> audience(User user) {
		Organizer o = organiser(user);
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT channel, COUNT(*) AS "people" FROM marketing_consents
				WHERE organizer_id = :o AND status = 'granted' GROUP BY channel
				""", new MapSqlParameterSource("o", o.getId()));
		Map<String, Object> counts = new HashMap<>(Map.of("email", 0L, "sms", 0L, "whatsapp", 0L));
		rows.forEach(r -> counts.put((String) r.get("channel"), r.get("people")));
		List<Map<String, Object>> past = db.queryForList("""
				SELECT id, channel, subject, audience, sent, created_at AS "createdAt" FROM campaigns
				WHERE organizer_id = :o ORDER BY created_at DESC LIMIT 20
				""", new MapSqlParameterSource("o", o.getId()));
		return Map.of("audience", counts, "campaigns", past);
	}

	@Transactional
	public Map<String, Object> sendCampaign(User user, Map<String, Object> body) {
		Organizer o = organiser(user);
		String channel;
		try {
			channel = GrowthRules.channel(str(body.get("channel")));
		} catch (IllegalArgumentException ex) {
			throw ApiException.bad(ex.getMessage());
		}
		String subject = str(body.get("subject"));
		String text = str(body.get("body"));
		UUID eventId = null;
		if (body.get("eventId") != null && !str(body.get("eventId")).isBlank()) {
			eventId = catalog.owned(user, UUID.fromString(str(body.get("eventId")))).getId();
		}
		OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
		List<OffsetDateTime> last = db.query("SELECT MAX(created_at) FROM campaigns WHERE organizer_id = :o",
				new MapSqlParameterSource("o", o.getId()), (rs, i) -> rs.getObject(1, OffsetDateTime.class));
		String problem = GrowthRules.problem(channel, subject, text, last.isEmpty() ? null : last.get(0), now);
		if (problem != null) {
			throw ApiException.bad(problem);
		}
		List<UUID> ids = db.queryForList("""
				SELECT user_id FROM marketing_consents WHERE organizer_id = :o AND channel = :c AND status = 'granted'
				""", new MapSqlParameterSource().addValue("o", o.getId()).addValue("c", channel), UUID.class);
		String message = GrowthRules.withOptOut(channel, o.getBusinessName(), text);
		int sent = 0;
		for (User u : users.findAllById(ids)) {
			try {
				notify.send(u, channel, "campaign", "email".equals(channel) ? subject + "\n\n" + message : message);
				sent++;
			} catch (RuntimeException ex) {
				// One bad number must not stop the rest.
			}
		}
		UUID id = UUID.randomUUID();
		db.update("""
				INSERT INTO campaigns (id, organizer_id, event_id, channel, subject, body, audience, sent, created_by)
				VALUES (:id, :o, :e, :c, :s, :b, :a, :n, :u)
				""", new MapSqlParameterSource().addValue("id", id).addValue("o", o.getId()).addValue("e", eventId).addValue("c", channel)
				.addValue("s", subject).addValue("b", text).addValue("a", ids.size()).addValue("n", sent).addValue("u", user.getId()));
		return Map.of("id", id, "audience", ids.size(), "sent", sent);
	}

	/** Free "Trending" row: upcoming published events with the most recent sales. Featured events are left out (they have their own row). */
	public List<Map<String, Object>> trending(String city, int limit) {
		MapSqlParameterSource p = new MapSqlParameterSource().addValue("city", city == null || city.isBlank() ? null : city.trim())
				.addValue("lim", Math.max(1, Math.min(20, limit)));
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT e.id, e.slug, e.title, e.city, e.venue_name AS "venueName", e.banner_image_url AS "bannerImageUrl",
				  e.start_date_time AS "startDateTime",
				  COALESCE((SELECT SUM(i.quantity) FROM orders o JOIN order_items i ON i.order_id = o.id
				    WHERE o.event_id = e.id AND o.status = 'paid' AND o.payment_completed_at > now() - interval '24 hours'), 0) AS t24,
				  COALESCE((SELECT SUM(i.quantity) FROM orders o JOIN order_items i ON i.order_id = o.id
				    WHERE o.event_id = e.id AND o.status = 'paid' AND o.payment_completed_at > now() - interval '7 days'), 0) AS t7,
				  (SELECT COUNT(*) FROM event_interests x WHERE x.event_id = e.id) AS interested
				FROM events e
				WHERE e.status = 'published' AND e.start_date_time > now() AND NOT e.featured
				  AND (CAST(:city AS VARCHAR) IS NULL OR lower(e.city) = lower(CAST(:city AS VARCHAR)))
				ORDER BY e.start_date_time LIMIT 300
				""", p);
		List<Map<String, Object>> scored = new ArrayList<>();
		for (Map<String, Object> r : rows) {
			double score = GrowthRules.trendingScore(num(r.remove("t24")), num(r.remove("t7")), num(r.remove("interested")));
			if (score > 0) {
				r.put("score", score);
				scored.add(r);
			}
		}
		scored.sort((a, b) -> Double.compare((double) b.get("score"), (double) a.get("score")));
		return scored.subList(0, Math.min(scored.size(), (int) p.getValue("lim")));
	}

	/** Organiser asks for a paid Featured spot. An admin switches it on once paid (events.featured, featured_until). */
	@Transactional
	public Map<String, Object> requestFeatured(User user, UUID eventId, int weeks) {
		Event e = catalog.owned(user, eventId);
		BigDecimal amount;
		try {
			amount = GrowthRules.featuredPrice(weeks);
		} catch (IllegalArgumentException ex) {
			throw ApiException.bad(ex.getMessage());
		}
		Integer open = db.queryForObject("SELECT COUNT(*) FROM featured_requests WHERE event_id = :e AND status IN ('requested','paid')",
				new MapSqlParameterSource("e", e.getId()), Integer.class);
		if (open != null && open > 0) {
			throw ApiException.conflict("You already asked to feature this event");
		}
		UUID id = UUID.randomUUID();
		db.update("INSERT INTO featured_requests (id, event_id, organizer_id, weeks, amount) VALUES (:id, :e, :o, :w, :a)",
				new MapSqlParameterSource().addValue("id", id).addValue("e", e.getId()).addValue("o", e.getOrganizerId())
						.addValue("w", weeks).addValue("a", amount));
		return Map.of("id", id, "weeks", weeks, "amount", amount, "status", "requested");
	}

	private static String str(Object o) {
		return o == null ? null : o.toString();
	}

	private static long num(Object o) {
		return o instanceof Number n ? n.longValue() : 0L;
	}
}

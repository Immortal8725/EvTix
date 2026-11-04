package za.vula.api.transport;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;
import za.vula.api.service.CatalogService;
import za.vula.api.service.EcosystemService;
import za.vula.api.service.NotifyService;

@Service
public class TransportService {
	private final NamedParameterJdbcTemplate db;
	private final CatalogService catalog;
	private final EcosystemService eco;
	private final NotifyService notify;
	private final AuthService auth;

	public TransportService(NamedParameterJdbcTemplate db, CatalogService catalog, EcosystemService eco, NotifyService notify, AuthService auth) {
		this.db = db;
		this.catalog = catalog;
		this.eco = eco;
		this.notify = notify;
		this.auth = auth;
	}

	private static MapSqlParameterSource p(String k, Object v) {
		return new MapSqlParameterSource(k, v);
	}

	private static <T> T rule(java.util.function.Supplier<T> s) {
		try {
			return s.get();
		} catch (IllegalArgumentException e) {
			throw ApiException.bad(e.getMessage());
		}
	}

	private static Instant instant(Object v) {
		if (v == null || v.toString().isBlank()) return null;
		try {
			return OffsetDateTime.parse(v.toString()).toInstant();
		} catch (RuntimeException e) {
			try {
				return Instant.parse(v.toString());
			} catch (RuntimeException e2) {
				throw ApiException.bad("Use a full date and time, e.g. 2026-12-05T17:00:00+02:00");
			}
		}
	}

	// ---------- public: ride links and shuttle routes ----------

	public Map<String, Object> eventTransport(UUID eventId) {
		List<Map<String, Object>> ev = db.queryForList(
				"SELECT venue_name, venue_address, city, lat, lng FROM events WHERE id = :e", p("e", eventId));
		if (ev.isEmpty()) throw ApiException.notFound("Event not found");
		Map<String, Object> e = ev.get(0);
		String venue = String.valueOf(e.get("venue_name"));
		String address = String.join(", ", Arrays.asList(Objects.toString(e.get("venue_address"), ""), Objects.toString(e.get("city"), ""))
				.stream().filter(s -> !s.isBlank()).toList());
		BigDecimal lat = (BigDecimal) e.get("lat"), lng = (BigDecimal) e.get("lng");
		Map<String, Object> rides = new LinkedHashMap<>();
		rides.put("uberThere", TransportRules.uberLink(venue, address, lat, lng, true));
		rides.put("uberHome", TransportRules.uberLink(venue, address, lat, lng, false));
		rides.put("bolt", TransportRules.boltLink());
		rides.put("address", address.isBlank() ? venue : venue + ", " + address);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("rides", rides);
		out.put("shuttles", routes(eventId, false));
		return out;
	}

	private List<Map<String, Object>> routes(UUID eventId, boolean includeInactive) {
		return db.queryForList("""
				SELECT r.id, r.pickup_point AS "pickupPoint", r.pickup_area AS "pickupArea", r.depart_at AS "departAt",
				  r.return_at AS "returnAt", r.seats, r.price, r.active,
				  r.seats - COALESCE((SELECT SUM(b.seats) FROM shuttle_bookings b JOIN orders o ON o.id = b.order_id
				    WHERE b.route_id = r.id AND %s), 0) AS "seatsLeft"
				FROM shuttle_routes r WHERE r.event_id = :e %s ORDER BY r.depart_at
				""".formatted(TransportRules.SEAT_HOLDING_SQL, includeInactive ? "" : "AND r.active"), p("e", eventId));
	}

	// ---------- organiser ----------

	public List<Map<String, Object>> organiserRoutes(User user, UUID eventId) {
		catalog.owned(user, eventId);
		return routes(eventId, true);
	}

	@Transactional
	public Map<String, Object> saveRoute(User user, UUID eventId, UUID routeId, Map<String, Object> body) {
		catalog.owned(user, eventId);
		String pickup = rule(() -> TransportRules.pickup(body.get("pickupPoint")));
		String area = Objects.toString(body.getOrDefault("pickupArea", ""), "").trim();
		int seats = rule(() -> TransportRules.routeSeats(body.get("seats")));
		BigDecimal price = rule(() -> TransportRules.price(body.get("price")));
		Instant depart = instant(body.get("departAt")), ret = instant(body.get("returnAt"));
		Timestamp end = db.queryForObject("SELECT end_date_time FROM events WHERE id = :e", p("e", eventId), Timestamp.class);
		rule(() -> {
			TransportRules.times(depart, ret, end == null ? null : end.toInstant());
			return null;
		});
		boolean active = !Boolean.FALSE.equals(body.get("active"));
		MapSqlParameterSource q = p("e", eventId).addValue("pp", pickup).addValue("pa", area.length() > 120 ? area.substring(0, 120) : area)
				.addValue("d", Timestamp.from(depart)).addValue("r", ret == null ? null : Timestamp.from(ret))
				.addValue("s", seats).addValue("pr", price).addValue("a", active);
		UUID id;
		if (routeId == null) {
			id = db.queryForObject("""
					INSERT INTO shuttle_routes (event_id, pickup_point, pickup_area, depart_at, return_at, seats, price, active)
					VALUES (:e, :pp, :pa, :d, :r, :s, :pr, :a) RETURNING id
					""", q, UUID.class);
		} else {
			Integer taken = db.queryForObject("""
					SELECT COALESCE(SUM(b.seats), 0) FROM shuttle_bookings b JOIN orders o ON o.id = b.order_id
					WHERE b.route_id = :id AND %s""".formatted(TransportRules.SEAT_HOLDING_SQL), p("id", routeId), Integer.class);
			if (taken != null && seats < taken) throw ApiException.conflict(taken + " seats are already booked; you can't go below that");
			int n = db.update("""
					UPDATE shuttle_routes SET pickup_point = :pp, pickup_area = :pa, depart_at = :d, return_at = :r, seats = :s,
					  price = CASE WHEN EXISTS (SELECT 1 FROM shuttle_bookings WHERE route_id = :id) THEN price ELSE :pr END, active = :a
					WHERE id = :id AND event_id = :e
					""", q.addValue("id", routeId));
			if (n == 0) throw ApiException.notFound("Shuttle not found");
			id = routeId;
		}
		return Map.of("id", id);
	}

	@Transactional
	public Map<String, Object> setRideHomeReminder(User user, UUID eventId, boolean on) {
		catalog.owned(user, eventId);
		db.update("UPDATE events SET ride_home_reminder = :on WHERE id = :e", p("e", eventId).addValue("on", on));
		return Map.of("rideHomeReminder", on);
	}

	/** Posts a shuttle brief to the services marketplace so transport operators can bid. */
	public Object postShuttleJob(User user, UUID eventId, Map<String, Object> body) {
		catalog.owned(user, eventId);
		Map<String, Object> job = new HashMap<>();
		job.put("eventId", eventId.toString());
		job.put("trade", "transport");
		job.put("title", body.getOrDefault("title", "Shuttle service"));
		job.put("budget", body.get("budget"));
		String routes = routes(eventId, true).stream()
				.map(r -> "- " + r.get("pickupPoint") + ", leaves " + r.get("departAt") + ", " + r.get("seats") + " seats")
				.reduce((a, b) -> a + "\n" + b).orElse("");
		String desc = Objects.toString(body.getOrDefault("description", ""), "");
		job.put("description", (desc + (routes.isEmpty() ? "" : "\n\nPlanned pickups:\n" + routes)).trim());
		return eco.postJob(user, job);
	}

	// ---------- buyer: shuttle seat on a held order ----------

	private Map<String, Object> myOrder(User user, UUID orderId) {
		List<Map<String, Object>> o = db.queryForList("SELECT id, event_id, total, status FROM orders WHERE id = :o AND user_id = :u FOR UPDATE",
				p("o", orderId).addValue("u", user.getId()));
		if (o.isEmpty()) throw ApiException.notFound("Order not found");
		return o.get(0);
	}

	@Transactional
	public Map<String, Object> setShuttle(User user, UUID orderId, Map<String, Object> body) {
		Map<String, Object> o = myOrder(user, orderId);
		if (!"held".equals(o.get("status"))) throw ApiException.conflict("Add a shuttle seat before you pay");
		BigDecimal existing = db.queryForList("SELECT amount FROM shuttle_bookings WHERE order_id = :o", p("o", orderId), BigDecimal.class)
				.stream().findFirst().orElse(BigDecimal.ZERO);
		BigDecimal base = ((BigDecimal) o.get("total")).subtract(existing);
		Object rid = body.get("routeId");
		if (rid == null || rid.toString().isBlank()) {
			db.update("DELETE FROM shuttle_bookings WHERE order_id = :o", p("o", orderId));
			db.update("UPDATE orders SET total = :t WHERE id = :o", p("o", orderId).addValue("t", base));
			return Map.of("shuttle", false, "total", base);
		}
		UUID routeId = UUID.fromString(rid.toString());
		int seats = rule(() -> TransportRules.bookingSeats(body.get("seats")));
		// Lock the route row so two buyers can't both take the last seat.
		List<Map<String, Object>> r = db.queryForList(
				"SELECT seats, price FROM shuttle_routes WHERE id = :r AND event_id = :e AND active FOR UPDATE",
				p("r", routeId).addValue("e", o.get("event_id")));
		if (r.isEmpty()) throw ApiException.notFound("That shuttle isn't available for this event");
		Integer taken = db.queryForObject("""
				SELECT COALESCE(SUM(b.seats), 0) FROM shuttle_bookings b JOIN orders o ON o.id = b.order_id
				WHERE b.route_id = :r AND b.order_id <> :o AND %s""".formatted(TransportRules.SEAT_HOLDING_SQL),
				p("r", routeId).addValue("o", orderId), Integer.class);
		if (!TransportRules.seatsFree((Integer) r.get(0).get("seats"), taken == null ? 0 : taken, seats)) {
			throw ApiException.conflict("Not enough shuttle seats left");
		}
		BigDecimal amount = TransportRules.amount((BigDecimal) r.get(0).get("price"), seats);
		db.update("""
				INSERT INTO shuttle_bookings (route_id, order_id, user_id, seats, amount) VALUES (:r, :o, :u, :s, :a)
				ON CONFLICT (order_id) DO UPDATE SET route_id = EXCLUDED.route_id, seats = EXCLUDED.seats, amount = EXCLUDED.amount
				""", p("r", routeId).addValue("o", orderId).addValue("u", user.getId()).addValue("s", seats).addValue("a", amount));
		BigDecimal total = base.add(amount);
		db.update("UPDATE orders SET total = :t WHERE id = :o", p("o", orderId).addValue("t", total));
		return Map.of("shuttle", true, "seats", seats, "amount", amount, "total", total);
	}

	public Map<String, Object> ticketShuttle(User user, UUID ticketId) {
		List<UUID> o = db.queryForList("SELECT order_id FROM tickets WHERE id = :t AND user_id = :u AND order_id IS NOT NULL",
				p("t", ticketId).addValue("u", user.getId()), UUID.class);
		if (o.isEmpty()) return new HashMap<>(Map.of());
		return orderShuttle(user, o.get(0));
	}

	/** Shown on the ticket and on checkout. */
	public Map<String, Object> orderShuttle(User user, UUID orderId) {
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT b.id, b.seats, b.amount, b.boarded_at AS "boardedAt", r.pickup_point AS "pickupPoint", r.depart_at AS "departAt",
				  r.return_at AS "returnAt", o.status AS "orderStatus"
				FROM shuttle_bookings b JOIN shuttle_routes r ON r.id = b.route_id JOIN orders o ON o.id = b.order_id
				WHERE b.order_id = :o AND o.user_id = :u
				""", p("o", orderId).addValue("u", user.getId()));
		Map<String, Object> out = new HashMap<>();
		out.put("shuttle", rows.isEmpty() ? null : rows.get(0));
		return out;
	}

	// ---------- gate: shuttle manifest ----------

	public Map<String, Object> manifest(AuthUser staff, UUID eventId) {
		AccessPolicy.requireScanCache(staff, eventId);
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT b.id AS "bookingId", r.id AS "routeId", r.pickup_point AS "pickupPoint", r.depart_at AS "departAt",
				  b.seats, b.boarded_at AS "boardedAt", u.first_name AS "firstName",
				  (SELECT t.booking_reference FROM tickets t WHERE t.order_id = b.order_id ORDER BY t.created_at LIMIT 1) AS "ticketRef"
				FROM shuttle_bookings b JOIN shuttle_routes r ON r.id = b.route_id JOIN orders o ON o.id = b.order_id
				JOIN users u ON u.id = b.user_id
				WHERE r.event_id = :e AND o.status IN ('paid','claimed')
				ORDER BY r.depart_at, u.first_name
				""", p("e", eventId));
		return Map.of("eventId", eventId, "passengers", rows);
	}

	@Transactional
	public Map<String, Object> board(AuthUser staff, UUID eventId, UUID bookingId) {
		AccessPolicy.requireScanCache(staff, eventId);
		int n = db.update("""
				UPDATE shuttle_bookings b SET boarded_at = COALESCE(boarded_at, now())
				FROM shuttle_routes r WHERE r.id = b.route_id AND r.event_id = :e AND b.id = :b
				""", p("e", eventId).addValue("b", bookingId));
		if (n == 0) throw ApiException.notFound("Passenger not found");
		return Map.of("boarded", true);
	}

	// ---------- lift sharing ----------

	private void requireTicket(User user, UUID eventId) {
		Boolean has = db.queryForObject("SELECT EXISTS (SELECT 1 FROM tickets WHERE event_id = :e AND user_id = :u AND status IN ('valid','used'))",
				p("e", eventId).addValue("u", user.getId()), Boolean.class);
		if (!Boolean.TRUE.equals(has)) throw ApiException.forbidden("Lift sharing is for ticket holders of this event");
	}

	@Transactional
	public Map<String, Object> optIn(User user, UUID eventId, Map<String, Object> body) {
		requireTicket(user, eventId);
		String kind = rule(() -> TransportRules.kind(body.get("kind")));
		String area = rule(() -> TransportRules.area(body.get("area")));
		int seats = body.get("seats") == null ? 1 : Math.max(1, Math.min(8, Integer.parseInt(body.get("seats").toString())));
		UUID id = db.queryForObject("""
				INSERT INTO lift_offers (event_id, user_id, kind, area, seats) VALUES (:e, :u, :k, :a, :s)
				ON CONFLICT (event_id, user_id) DO UPDATE SET kind = EXCLUDED.kind, area = EXCLUDED.area, seats = EXCLUDED.seats
				RETURNING id
				""", p("e", eventId).addValue("u", user.getId()).addValue("k", kind).addValue("a", area).addValue("s", seats), UUID.class);
		return Map.of("id", id, "kind", kind, "area", area);
	}

	@Transactional
	public Map<String, Object> optOut(User user, UUID eventId) {
		db.update("DELETE FROM lift_offers WHERE event_id = :e AND user_id = :u", p("e", eventId).addValue("u", user.getId()));
		return Map.of("removed", true);
	}

	public Map<String, Object> matches(User user, UUID eventId) {
		List<Map<String, Object>> mine = db.queryForList("SELECT id, kind, area FROM lift_offers WHERE event_id = :e AND user_id = :u",
				p("e", eventId).addValue("u", user.getId()));
		if (mine.isEmpty()) return Map.of("mine", Map.of(), "matches", List.of(), "requests", List.of());
		Map<String, Object> me = mine.get(0);
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT l.id, l.kind, l.area, l.seats, u.first_name, u.phone,
				  (SELECT q.status FROM lift_requests q WHERE (q.from_offer = :me AND q.to_offer = l.id) OR (q.from_offer = l.id AND q.to_offer = :me)
				   ORDER BY (q.status = 'accepted') DESC LIMIT 1) AS link
				FROM lift_offers l JOIN users u ON u.id = l.user_id
				WHERE l.event_id = :e AND l.user_id <> :u AND NOT l.hidden AND l.kind = :k AND lower(l.area) = lower(:a)
				ORDER BY l.created_at LIMIT 50
				""", p("e", eventId).addValue("u", user.getId()).addValue("me", me.get("id"))
				.addValue("k", TransportRules.opposite((String) me.get("kind"))).addValue("a", me.get("area")));
		List<Map<String, Object>> out = new ArrayList<>();
		for (Map<String, Object> r : rows) {
			boolean accepted = "accepted".equals(r.get("link"));
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("id", r.get("id"));
			m.put("kind", r.get("kind"));
			m.put("area", r.get("area"));
			m.put("seats", r.get("seats"));
			m.put("firstName", r.get("first_name"));
			m.put("status", r.get("link") == null ? "none" : r.get("link"));
			// POPIA: the full number only after both people have agreed to share.
			m.put("phone", accepted ? r.get("phone") : TransportRules.maskPhone((String) r.get("phone")));
			out.add(m);
		}
		List<Map<String, Object>> incoming = db.queryForList("""
				SELECT q.id, l.area, u.first_name AS "firstName", l.kind FROM lift_requests q
				JOIN lift_offers l ON l.id = q.from_offer JOIN users u ON u.id = l.user_id
				WHERE q.to_offer = :me AND q.status = 'pending' AND NOT l.hidden
				""", p("me", me.get("id")));
		return Map.of("mine", me, "matches", out, "requests", incoming);
	}

	@Transactional
	public Map<String, Object> request(User user, UUID offerId) {
		Map<String, Object> target = offer(offerId);
		UUID eventId = (UUID) target.get("event_id");
		List<UUID> mine = db.queryForList("SELECT id FROM lift_offers WHERE event_id = :e AND user_id = :u",
				p("e", eventId).addValue("u", user.getId()), UUID.class);
		if (mine.isEmpty()) throw ApiException.conflict("Opt in to lift sharing first");
		if (user.getId().equals(target.get("user_id"))) throw ApiException.bad("That's your own lift");
		db.update("INSERT INTO lift_requests (from_offer, to_offer) VALUES (:f, :t) ON CONFLICT DO NOTHING",
				p("f", mine.get(0)).addValue("t", offerId));
		notify.inApp(auth.require((UUID) target.get("user_id")), "lift_request",
				user.getFirstName() + " wants to share a lift. Open lift sharing to accept or decline.");
		return Map.of("requested", true);
	}

	@Transactional
	public Map<String, Object> answer(User user, UUID requestId, boolean accept) {
		List<Map<String, Object>> q = db.queryForList("""
				SELECT q.id, f.user_id AS from_user FROM lift_requests q JOIN lift_offers t ON t.id = q.to_offer
				JOIN lift_offers f ON f.id = q.from_offer WHERE q.id = :q AND t.user_id = :u
				""", p("q", requestId).addValue("u", user.getId()));
		if (q.isEmpty()) throw ApiException.notFound("Request not found");
		db.update("UPDATE lift_requests SET status = :s WHERE id = :q", p("q", requestId).addValue("s", accept ? "accepted" : "declined"));
		if (accept) {
			notify.inApp(auth.require((UUID) q.get(0).get("from_user")), "lift_accepted",
					user.getFirstName() + " accepted your lift request. Their number is now in lift sharing.");
		}
		return Map.of("status", accept ? "accepted" : "declined");
	}

	@Transactional
	public Map<String, Object> report(User user, UUID offerId, Map<String, Object> body) {
		Map<String, Object> target = offer(offerId);
		if (user.getId().equals(target.get("user_id"))) throw ApiException.bad("You can't report yourself");
		String reason = rule(() -> TransportRules.reportReason(body.get("reason")));
		db.update("INSERT INTO lift_reports (offer_id, reporter_id, reason) VALUES (:o, :u, :r) ON CONFLICT DO NOTHING",
				p("o", offerId).addValue("u", user.getId()).addValue("r", reason));
		Integer n = db.queryForObject("SELECT COUNT(*) FROM lift_reports WHERE offer_id = :o", p("o", offerId), Integer.class);
		if (TransportRules.hideAfterReports(n == null ? 0 : n)) {
			db.update("UPDATE lift_offers SET hidden = TRUE WHERE id = :o", p("o", offerId));
		}
		// Hide them from the reporter straight away by declining any open link.
		db.update("""
				UPDATE lift_requests SET status = 'declined' WHERE status <> 'declined' AND
				  ((to_offer = :o AND from_offer IN (SELECT id FROM lift_offers WHERE user_id = :u))
				   OR (from_offer = :o AND to_offer IN (SELECT id FROM lift_offers WHERE user_id = :u)))
				""", p("o", offerId).addValue("u", user.getId()));
		return Map.of("reported", true);
	}

	public List<Map<String, Object>> reports(UUID eventId) {
		return db.queryForList("""
				SELECT r.id, r.reason, r.created_at AS "createdAt", l.id AS "offerId", l.hidden, l.area
				FROM lift_reports r JOIN lift_offers l ON l.id = r.offer_id WHERE l.event_id = :e ORDER BY r.created_at DESC
				""", p("e", eventId));
	}

	public List<Map<String, Object>> organiserReports(User user, UUID eventId) {
		catalog.owned(user, eventId);
		return reports(eventId);
	}

	private Map<String, Object> offer(UUID id) {
		List<Map<String, Object>> o = db.queryForList("SELECT id, event_id, user_id FROM lift_offers WHERE id = :o AND NOT hidden", p("o", id));
		if (o.isEmpty()) throw ApiException.notFound("Lift not found");
		return o.get(0);
	}

	// ---------- schedules ----------

	/** Ride-home reminder, once per ticket holder, through the normal notification channel. */
	@Scheduled(cron = "${VULA_RIDE_HOME_CRON:0 */5 * * * *}", zone = "Africa/Johannesburg")
	public void rideHomeReminders() {
		List<Map<String, Object>> due = db.queryForList("""
				SELECT DISTINCT e.id AS event_id, t.user_id, e.title FROM events e JOIN tickets t ON t.event_id = e.id
				WHERE e.ride_home_reminder AND e.end_date_time > now() AND e.end_date_time <= now() + interval '45 minutes'
				  AND t.status IN ('valid','used')
				  AND NOT EXISTS (SELECT 1 FROM ride_home_sent s WHERE s.event_id = e.id AND s.user_id = t.user_id)
				LIMIT 2000
				""", new MapSqlParameterSource());
		for (Map<String, Object> r : due) {
			int claimed = db.update("INSERT INTO ride_home_sent (event_id, user_id) VALUES (:e, :u) ON CONFLICT DO NOTHING",
					p("e", r.get("event_id")).addValue("u", r.get("user_id")));
			if (claimed == 0) continue;
			try {
				User u = auth.require((UUID) r.get("user_id"));
				List<Map<String, Object>> shuttle = db.queryForList("""
						SELECT r.pickup_point, r.return_at FROM shuttle_bookings b JOIN shuttle_routes r ON r.id = b.route_id
						JOIN orders o ON o.id = b.order_id WHERE r.event_id = :e AND b.user_id = :u AND o.status IN ('paid','claimed') LIMIT 1
						""", p("e", r.get("event_id")).addValue("u", r.get("user_id")));
				String body = shuttle.isEmpty() || shuttle.get(0).get("return_at") == null
						? r.get("title") + " ends soon. Plan your ride home: open your ticket for Uber, Bolt and lift sharing."
						: r.get("title") + " ends soon. Your shuttle back to " + shuttle.get(0).get("pickup_point") + " leaves at "
								+ java.time.format.DateTimeFormatter.ofPattern("HH:mm").withZone(java.time.ZoneId.of("Africa/Johannesburg"))
										.format(((Timestamp) shuttle.get(0).get("return_at")).toInstant()) + ". Open your ticket for details.";
				if (NotifyService.deliverOnWhatsApp(u)) notify.whatsapp(u, "ride_home", body);
				else notify.inApp(u, "ride_home", body);
			} catch (RuntimeException ignored) {
				// One bad row mustn't stop the rest; the sent marker stops repeats.
			}
		}
	}

	/** POPIA retention: lift-share data goes 7 days after the event ends. */
	@Scheduled(cron = "${VULA_LIFT_PURGE_CRON:0 40 3 * * *}", zone = "Africa/Johannesburg")
	public void purgeLifts() {
		db.update("""
				DELETE FROM lift_offers l USING events e WHERE e.id = l.event_id AND e.end_date_time < now() - interval '7 days'
				""", new MapSqlParameterSource());
	}
}

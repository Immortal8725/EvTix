package za.vula.api.web;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;
import za.vula.api.domain.User;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;
import za.vula.api.service.CatalogService;

/** Compact views for the mobile organiser and crew modes. Ownership is checked server-side on every call. */
@RestController
@RequestMapping("/api/v1/mobile")
public class MobileStaffController {
	private final NamedParameterJdbcTemplate db;
	private final CatalogService catalog;
	private final AuthService auth;

	public MobileStaffController(NamedParameterJdbcTemplate db, CatalogService catalog, AuthService auth) {
		this.db = db;
		this.catalog = catalog;
		this.auth = auth;
	}

	/** Sales, check-ins, door till, staff (no PINs) and crew for one of my events. */
	@GetMapping("/organiser/events/{id}/summary")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> summary(@PathVariable UUID id) {
		Event e = catalog.owned(me(), id);
		MapSqlParameterSource p = new MapSqlParameterSource("id", e.getId());
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("eventId", e.getId());
		out.put("title", e.getTitle());
		out.put("status", e.getStatus());
		out.put("description", e.getDescription());
		out.put("startDateTime", e.getStartDateTime());
		out.put("ticketTypes", db.queryForList("SELECT id, name, price, quantity_total AS \"quantity\", quantity_sold AS \"sold\", "
				+ "quantity_available AS \"available\", quantity_held AS \"held\" FROM ticket_types WHERE event_id = :id ORDER BY sort_order", p));
		out.put("tickets", db.queryForMap("SELECT COUNT(*) FILTER (WHERE status IN ('valid','used')) AS \"issued\", "
				+ "COUNT(*) FILTER (WHERE status = 'used') AS \"checkedIn\" FROM tickets WHERE event_id = :id", p));
		out.put("sales", db.queryForMap("SELECT COUNT(*) AS \"paidOrders\", COALESCE(SUM(total), 0) AS \"gross\" "
				+ "FROM orders WHERE event_id = :id AND status = 'paid'", p));
		out.put("doorTill", db.queryForList("SELECT COALESCE(tender, 'other') AS tender, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS amount "
				+ "FROM door_audit WHERE event_id = :id AND action LIKE '%sale%' GROUP BY 1 ORDER BY 1", p));
		out.put("staff", db.queryForList("SELECT s.id, s.role, s.gate, s.is_active AS \"active\", s.scan_count AS \"scanCount\", "
				+ "COALESCE(u.first_name, 'Door staff') AS \"name\" FROM staff s LEFT JOIN users u ON u.id = s.user_id "
				+ "WHERE s.event_id = :id ORDER BY s.role, s.gate", p));
		out.put("crew", db.queryForList("SELECT b.id, b.role, b.shift, b.status, b.rate, COALESCE(u.first_name, 'Crew') AS \"name\" "
				+ "FROM crew_bookings b JOIN crew_members m ON m.id = b.crew_id LEFT JOIN users u ON u.id = m.user_id "
				+ "WHERE b.event_id = :id ORDER BY b.role", p));
		return out;
	}

	/** Quick edits from the phone: description, and price/capacity of existing ticket types on this event. */
	@PutMapping("/organiser/events/{id}/quick")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	@Transactional
	@SuppressWarnings("unchecked")
	public Map<String, Object> quick(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		Event e = catalog.owned(me(), id);
		if (body.get("description") != null) {
			String d = body.get("description").toString().trim();
			if (d.isEmpty() || d.length() > 5000) throw ApiException.bad("Description must be 1 to 5000 characters");
			db.update("UPDATE events SET description = :d, updated_at = NOW() WHERE id = :id",
					new MapSqlParameterSource().addValue("d", d).addValue("id", e.getId()));
		}
		if (body.get("ticketTypes") instanceof List<?> list) {
			for (Object o : list) {
				Map<String, Object> t = (Map<String, Object>) o;
				UUID tid = UUID.fromString(String.valueOf(t.get("id")));
				Map<String, Object> row = db.queryForList("SELECT quantity_sold, quantity_held FROM ticket_types WHERE id = :t AND event_id = :e",
						new MapSqlParameterSource().addValue("t", tid).addValue("e", e.getId())).stream().findFirst()
						.orElseThrow(() -> ApiException.forbidden("That ticket type is not on this event"));
				int sold = ((Number) row.get("quantity_sold")).intValue();
				int held = ((Number) row.get("quantity_held")).intValue();
				if (t.get("price") != null) {
					BigDecimal price = new BigDecimal(t.get("price").toString());
					if (price.signum() < 0) throw ApiException.bad("Price cannot be negative");
					db.update("UPDATE ticket_types SET price = :p, updated_at = NOW() WHERE id = :t",
							new MapSqlParameterSource().addValue("p", price).addValue("t", tid));
				}
				if (t.get("quantity") != null) {
					int qty = Integer.parseInt(t.get("quantity").toString());
					if (qty < sold + held || qty <= 0) throw ApiException.bad("Capacity cannot go below tickets already sold or held (" + (sold + held) + ")");
					db.update("UPDATE ticket_types SET quantity_total = :q, quantity_available = :a, updated_at = NOW() WHERE id = :t",
							new MapSqlParameterSource().addValue("q", qty).addValue("a", qty - sold - held).addValue("t", tid));
				}
			}
			db.update("UPDATE events SET total_capacity = (SELECT COALESCE(SUM(quantity_total), 0) FROM ticket_types WHERE event_id = :id), "
					+ "updated_at = NOW() WHERE id = :id", new MapSqlParameterSource("id", e.getId()));
		}
		return summary(id);
	}

	/** My crew shifts with event details. */
	@GetMapping("/crew/shifts")
	public Map<String, Object> shifts() {
		User u = me();
		List<Map<String, Object>> rows = db.queryForList("SELECT b.id, b.role, b.shift, b.status, b.rate, e.id AS \"eventId\", e.title AS \"eventTitle\", "
				+ "e.venue_name AS \"venueName\", e.venue_address AS \"venueAddress\", e.city, e.start_date_time AS \"startDateTime\", "
				+ "e.end_date_time AS \"endDateTime\", o.business_name AS \"organiser\" FROM crew_bookings b "
				+ "JOIN crew_members m ON m.id = b.crew_id JOIN events e ON e.id = b.event_id JOIN organizers o ON o.id = b.organizer_id "
				+ "WHERE m.user_id = :u ORDER BY e.start_date_time", new MapSqlParameterSource("u", u.getId()));
		return Map.of("shifts", rows);
	}

	/** Crew check-in for my own shift. */
	@PostMapping("/crew/shifts/{id}/check-in")
	@Transactional
	public Map<String, Object> checkIn(@PathVariable UUID id) {
		User u = me();
		int n = db.update("UPDATE crew_bookings SET status = 'checked_in' WHERE id = :id AND status = 'booked' "
				+ "AND crew_id IN (SELECT id FROM crew_members WHERE user_id = :u)",
				new MapSqlParameterSource().addValue("id", id).addValue("u", u.getId()));
		if (n == 0) throw ApiException.bad("This is not your open shift");
		return Map.of("id", id, "status", "checked_in");
	}

	private User me() {
		if (AuthUser.current().isStaff()) throw ApiException.forbidden("Sign in with your own account");
		return auth.require(AuthUser.current().id());
	}
}

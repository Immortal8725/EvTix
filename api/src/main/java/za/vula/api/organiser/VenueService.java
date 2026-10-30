package za.vula.api.organiser;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Organizer;

/** Saved venues. Every query is scoped to the calling organiser, so one organiser never sees another's venues. */
@Service
public class VenueService {
	private final JdbcTemplate db;

	public VenueService(JdbcTemplate db) {
		this.db = db;
	}

	public List<Map<String, Object>> list(Organizer o) {
		return db.queryForList("""
				SELECT id, name, address, city, seat_count, updated_at FROM saved_venues WHERE organizer_id = ? ORDER BY lower(name)
				""", o.getId()).stream().map(r -> {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("id", r.get("id"));
			m.put("name", r.get("name"));
			m.put("address", r.get("address"));
			m.put("city", r.get("city"));
			m.put("seatCount", r.get("seat_count"));
			m.put("updatedAt", String.valueOf(r.get("updated_at")));
			return m;
		}).toList();
	}

	public Map<String, Object> get(Organizer o, UUID id) {
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT id, name, address, city, plan, seat_count FROM saved_venues WHERE id = ? AND organizer_id = ?", id, o.getId());
		if (rows.isEmpty()) {
			throw ApiException.notFound("Venue not found");
		}
		Map<String, Object> r = rows.get(0);
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", r.get("id"));
		m.put("name", r.get("name"));
		m.put("address", r.get("address"));
		m.put("city", r.get("city"));
		m.put("seatCount", r.get("seat_count"));
		m.put("plan", SeatPlan.read((String) r.get("plan")));
		return m;
	}

	public Map<String, Object> create(Organizer o, Map<String, Object> body) {
		Integer n = db.queryForObject("SELECT count(*) FROM saved_venues WHERE organizer_id = ?", Integer.class, o.getId());
		if (n != null && n >= 50) {
			throw ApiException.bad("You can save up to 50 venues");
		}
		VenueRules.Plan plan = VenueRules.plan(body.get("plan"));
		UUID id = UUID.randomUUID();
		db.update("INSERT INTO saved_venues (id, organizer_id, name, address, city, plan, seat_count) VALUES (?, ?, ?, ?, ?, ?, ?)", id,
				o.getId(), VenueRules.text(body.get("name"), 120, "Venue name", true), VenueRules.text(body.get("address"), 200, "Address", false),
				VenueRules.text(body.get("city"), 80, "City", false), plan.json(), plan.seats());
		return get(o, id);
	}

	/** Rename or edit details, and replace the layout only when a plan is sent ("Update saved venue"). */
	public Map<String, Object> update(Organizer o, UUID id, Map<String, Object> body) {
		get(o, id);
		if (body.containsKey("name")) {
			db.update("UPDATE saved_venues SET name = ?, updated_at = now() WHERE id = ? AND organizer_id = ?",
					VenueRules.text(body.get("name"), 120, "Venue name", true), id, o.getId());
		}
		if (body.containsKey("address") || body.containsKey("city")) {
			db.update("UPDATE saved_venues SET address = ?, city = ?, updated_at = now() WHERE id = ? AND organizer_id = ?",
					VenueRules.text(body.get("address"), 200, "Address", false), VenueRules.text(body.get("city"), 80, "City", false), id, o.getId());
		}
		if (body.containsKey("plan")) {
			VenueRules.Plan plan = VenueRules.plan(body.get("plan"));
			db.update("UPDATE saved_venues SET plan = ?, seat_count = ?, updated_at = now() WHERE id = ? AND organizer_id = ?", plan.json(),
					plan.seats(), id, o.getId());
		}
		return get(o, id);
	}

	public Map<String, Object> delete(Organizer o, UUID id) {
		if (db.update("DELETE FROM saved_venues WHERE id = ? AND organizer_id = ?", id, o.getId()) != 1) {
			throw ApiException.notFound("Venue not found");
		}
		return Map.of("deleted", true);
	}
}

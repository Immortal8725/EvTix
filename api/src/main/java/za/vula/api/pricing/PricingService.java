package za.vula.api.pricing;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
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
import za.vula.api.service.CatalogService;

@Service
public class PricingService {
	private final NamedParameterJdbcTemplate db;
	private final CatalogService catalog;

	public PricingService(NamedParameterJdbcTemplate db, CatalogService catalog) {
		this.db = db;
		this.catalog = catalog;
	}

	/** Organiser opts a ticket type in or out. Opting out restores the set price. */
	@Transactional
	public Map<String, Object> configure(User user, UUID eventId, UUID typeId, boolean on, BigDecimal min, BigDecimal max) {
		Event e = catalog.owned(user, eventId);
		MapSqlParameterSource p = new MapSqlParameterSource("t", typeId).addValue("e", e.getId());
		List<BigDecimal> base = db.queryForList("SELECT COALESCE(price_base, price) FROM ticket_types WHERE id = :t AND event_id = :e", p, BigDecimal.class);
		if (base.isEmpty()) throw ApiException.notFound("Ticket type not found");
		if (on) {
			String problem = PricingRules.configProblem(base.get(0), min, max);
			if (problem != null) throw ApiException.bad(problem);
			db.update("""
					UPDATE ticket_types SET dynamic_pricing = true, price_base = COALESCE(price_base, price), price_min = :mn, price_max = :mx,
					  price_updated_at = now() WHERE id = :t
					""", p.addValue("mn", min).addValue("mx", max));
		} else {
			db.update("UPDATE ticket_types SET dynamic_pricing = false, price = COALESCE(price_base, price), price_updated_at = now() WHERE id = :t", p);
		}
		return quote(typeId);
	}

	public Map<String, Object> quote(UUID typeId) {
		Map<String, Object> r = db.queryForMap("""
				SELECT price, COALESCE(price_base, price) AS base, dynamic_pricing, price_min, price_max FROM ticket_types WHERE id = :t
				""", new MapSqlParameterSource("t", typeId));
		BigDecimal price = (BigDecimal) r.get("price");
		BigDecimal base = (BigDecimal) r.get("base");
		boolean dyn = Boolean.TRUE.equals(r.get("dynamic_pricing"));
		return Map.of("price", price, "basePrice", base, "dynamic", dyn, "label", dyn ? PricingRules.label(base, price) : "Standard price",
				"note", "The price you see when you reserve is the price you pay.");
	}

	/** Every 15 minutes. Changing ticket_types.price never touches existing holds: order items keep the unit price they were made with. */
	@Scheduled(fixedDelayString = "${VULA_PRICING_INTERVAL_MS:900000}", initialDelay = 120000)
	@Transactional
	public void recalculate() {
		OffsetDateTime now = OffsetDateTime.now();
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT t.id, t.price, t.price_base, t.price_min, t.price_max, t.quantity_available,
				  COALESCE(t.sale_end, e.start_date_time) AS ends,
				  (SELECT COALESCE(SUM(i.quantity), 0) FROM order_items i JOIN orders o ON o.id = i.order_id
				    WHERE i.ticket_type_id = t.id AND o.status = 'paid' AND o.payment_completed_at > now() - interval '24 hours') AS sold24
				FROM ticket_types t JOIN events e ON e.id = t.event_id
				WHERE t.dynamic_pricing AND t.price_base IS NOT NULL AND COALESCE(t.sale_end, e.start_date_time) > now()
				""", new MapSqlParameterSource());
		for (Map<String, Object> r : rows) {
			OffsetDateTime ends = ((java.sql.Timestamp) r.get("ends")).toInstant().atOffset(now.getOffset());
			double days = Duration.between(now, ends).toMinutes() / 1440.0;
			BigDecimal next = PricingRules.next((BigDecimal) r.get("price_base"), (BigDecimal) r.get("price"), (BigDecimal) r.get("price_min"),
					(BigDecimal) r.get("price_max"), ((Number) r.get("sold24")).intValue(), ((Number) r.get("quantity_available")).intValue(), days);
			if (next.compareTo((BigDecimal) r.get("price")) != 0) {
				db.update("UPDATE ticket_types SET price = :p, price_updated_at = now() WHERE id = :t",
						new MapSqlParameterSource("p", next).addValue("t", r.get("id")));
			}
		}
	}
}

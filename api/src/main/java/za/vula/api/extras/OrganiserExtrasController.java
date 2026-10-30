package za.vula.api.extras;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.domain.Event;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;
import za.vula.api.service.CatalogService;

/** Organiser read-outs and switches for dynamic pricing, refund cover and cashless. Ownership is checked on every call. */
@RestController
@RequestMapping("/api/v1/organizer/events/{id}")
@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
public class OrganiserExtrasController {
	private final NamedParameterJdbcTemplate db;
	private final CatalogService catalog;
	private final AuthService auth;

	public OrganiserExtrasController(NamedParameterJdbcTemplate db, CatalogService catalog, AuthService auth) {
		this.db = db;
		this.catalog = catalog;
		this.auth = auth;
	}

	private MapSqlParameterSource owned(UUID id) {
		Event e = catalog.owned(auth.require(AuthUser.current().id()), id);
		return new MapSqlParameterSource("e", e.getId());
	}

	@GetMapping("/dynamic-pricing")
	public List<Map<String, Object>> pricing(@PathVariable UUID id) {
		return db.queryForList("""
				SELECT id, name, price, COALESCE(price_base, price) AS "basePrice", dynamic_pricing AS dynamic,
				  price_min AS min, price_max AS max, price_updated_at AS "updatedAt"
				FROM ticket_types WHERE event_id = :e ORDER BY price
				""", owned(id));
	}

	@GetMapping("/refund-cover")
	public Map<String, Object> cover(@PathVariable UUID id) {
		MapSqlParameterSource p = owned(id);
		Map<String, Object> out = new HashMap<>(db.queryForMap("""
				SELECT e.refund_cover_enabled AS enabled,
				  COUNT(ip.id) FILTER (WHERE ip.status IN ('active','claimed')) AS policies,
				  COALESCE(SUM(ip.premium) FILTER (WHERE ip.status IN ('active','claimed')), 0) AS premiums,
				  COUNT(ip.id) FILTER (WHERE ip.status = 'claimed') AS claimed
				FROM events e LEFT JOIN orders o ON o.event_id = e.id LEFT JOIN insurance_policies ip ON ip.order_id = o.id
				WHERE e.id = :e GROUP BY e.refund_cover_enabled
				""", p));
		out.put("note", "Cover is sold by the insurance partner. Azantix and the organiser do not decide claims.");
		return out;
	}

	@PutMapping("/refund-cover")
	public Map<String, Object> setCover(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		MapSqlParameterSource p = owned(id).addValue("on", Boolean.TRUE.equals(body.get("enabled")));
		db.update("UPDATE events SET refund_cover_enabled = :on WHERE id = :e", p);
		return cover(id);
	}

	/** Totals only, no buyer names: wallets, top-ups, charges, refunds and offline charges still to reconcile. */
	@GetMapping("/cashless/summary")
	public Map<String, Object> cashless(@PathVariable UUID id) {
		MapSqlParameterSource p = owned(id);
		Map<String, Object> out = new HashMap<>(db.queryForMap("""
				SELECT COUNT(DISTINCT w.id) AS wallets,
				  (SELECT COUNT(*) FROM wristbands b JOIN cashless_wallets x ON x.id = b.wallet_id WHERE x.event_id = :e AND b.active) AS wristbands,
				  COALESCE((SELECT SUM(balance_cents) FROM cashless_wallets WHERE event_id = :e), 0) AS "balanceCents",
				  COALESCE(SUM(l.amount_cents) FILTER (WHERE l.kind = 'topup'), 0) AS "topupCents",
				  COALESCE(SUM(l.amount_cents) FILTER (WHERE l.kind = 'charge'), 0) AS "chargeCents",
				  COALESCE(SUM(l.amount_cents) FILTER (WHERE l.kind = 'refund'), 0) AS "refundCents",
				  COUNT(l.id) FILTER (WHERE l.kind = 'charge' AND l.offline) AS "offlineCharges"
				FROM cashless_wallets w LEFT JOIN cashless_ledger l ON l.wallet_id = w.id WHERE w.event_id = :e
				""", p));
		out.put("recent", db.queryForList("""
				SELECT l.kind, l.amount_cents AS "amountCents", l.offline, l.created_at AS "at"
				FROM cashless_ledger l JOIN cashless_wallets w ON w.id = l.wallet_id WHERE w.event_id = :e
				ORDER BY l.created_at DESC LIMIT 20
				""", p));
		return out;
	}
}

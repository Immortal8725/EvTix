package za.vula.api.insurance;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;

@Service
public class InsuranceService {
	private final NamedParameterJdbcTemplate db;
	private final InsuranceProvider provider;

	public InsuranceService(NamedParameterJdbcTemplate db, InsuranceProvider provider) {
		this.db = db;
		this.provider = provider;
	}

	private Map<String, Object> order(User user, UUID orderId) {
		List<Map<String, Object>> o = db.queryForList("SELECT id, total, status FROM orders WHERE id = :o AND user_id = :u",
				new MapSqlParameterSource("o", orderId).addValue("u", user.getId()));
		if (o.isEmpty()) throw ApiException.notFound("Order not found");
		return o.get(0);
	}

	private void requireEnabled(UUID orderId) {
		Boolean on = db.queryForObject("SELECT e.refund_cover_enabled FROM orders o JOIN events e ON e.id = o.event_id WHERE o.id = :o",
				new MapSqlParameterSource("o", orderId), Boolean.class);
		if (!Boolean.TRUE.equals(on)) throw ApiException.conflict("Refund cover is not offered for this event");
	}

	public Map<String, Object> quote(User user, UUID orderId) {
		order(user, orderId);
		requireEnabled(orderId);
		var q = provider.quote((BigDecimal) order(user, orderId).get("total"));
		return Map.of("premium", q.premium(), "cover", q.cover(), "provider", provider.name(), "optional", true);
	}

	/** Opt-in while the order is still held; the premium is bound when the order is paid. */
	@Transactional
	public Map<String, Object> optIn(User user, UUID orderId, boolean want) {
		Map<String, Object> o = order(user, orderId);
		if (!"held".equals(o.get("status"))) throw ApiException.conflict("Add cover before you pay");
		if (want) requireEnabled(orderId);
		MapSqlParameterSource p = new MapSqlParameterSource("o", orderId);
		BigDecimal existing = db.queryForList("SELECT premium FROM insurance_policies WHERE order_id = :o AND status = 'quoted'", p, BigDecimal.class)
				.stream().findFirst().orElse(BigDecimal.ZERO);
		BigDecimal base = ((BigDecimal) o.get("total")).subtract(existing);
		if (!want) {
			db.update("DELETE FROM insurance_policies WHERE order_id = :o AND status = 'quoted'", p);
			db.update("UPDATE orders SET total = :t WHERE id = :o", p.addValue("t", base));
			return Map.of("insured", false, "total", base);
		}
		var q = provider.quote(base);
		db.update("""
				INSERT INTO insurance_policies (order_id, provider, premium, cover) VALUES (:o, :pr, :pm, :c)
				ON CONFLICT (order_id) DO UPDATE SET premium = EXCLUDED.premium, cover = EXCLUDED.cover
				""", p.addValue("pr", provider.name()).addValue("pm", q.premium()).addValue("c", q.cover()));
		BigDecimal total = base.add(q.premium());
		db.update("UPDATE orders SET total = :t WHERE id = :o", p.addValue("t", total));
		return Map.of("insured", true, "premium", q.premium(), "total", total);
	}

	/** Call from the payment-confirmed path. */
	@Transactional
	public void bindIfQuoted(UUID orderId) {
		List<Map<String, Object>> rows = db.queryForList("SELECT id, premium, cover FROM insurance_policies WHERE order_id = :o AND status = 'quoted'",
				new MapSqlParameterSource("o", orderId));
		for (Map<String, Object> r : rows) {
			String ref = provider.bind(orderId.toString(), (BigDecimal) r.get("premium"), (BigDecimal) r.get("cover"));
			db.update("UPDATE insurance_policies SET status = 'active', provider_ref = :r WHERE id = :id",
					new MapSqlParameterSource("r", ref).addValue("id", r.get("id")));
		}
	}

	/** Claim: provider decides; an approval becomes a pending refund row that the normal refund flow pays out. */
	@Transactional
	public Map<String, Object> claim(User user, UUID orderId, String reason, String detail) {
		order(user, orderId);
		List<Map<String, Object>> pol = db.queryForList("""
				SELECT p.id, p.status, p.cover, p.provider_ref, e.start_date_time <= now() AS started,
				  EXISTS (SELECT 1 FROM tickets t WHERE t.order_id = p.order_id AND t.scan_count > 0) AS scanned
				FROM insurance_policies p JOIN orders o ON o.id = p.order_id JOIN events e ON e.id = o.event_id
				WHERE p.order_id = :o FOR UPDATE OF p
				""", new MapSqlParameterSource("o", orderId));
		if (pol.isEmpty()) throw ApiException.notFound("This order has no cover");
		Map<String, Object> p = pol.get(0);
		String problem = InsuranceRules.claimProblem(reason, (String) p.get("status"), Boolean.TRUE.equals(p.get("started")),
				Boolean.TRUE.equals(p.get("scanned")));
		if (problem != null) throw ApiException.bad(problem);
		var d = provider.claim((String) p.get("provider_ref"), reason, detail);
		UUID refund = null;
		if (d.approved()) {
			refund = db.queryForObject("""
					INSERT INTO refunds (order_id, requested_by, reason, status, amount, kind) VALUES (:o, :u, :r, 'pending', :a, 'insurance')
					RETURNING id
					""", new MapSqlParameterSource("o", orderId).addValue("u", user.getId()).addValue("r", "Insurance: " + reason)
					.addValue("a", p.get("cover")), UUID.class);
		}
		db.update("""
				INSERT INTO insurance_claims (policy_id, reason, detail, status, refund_id) VALUES (:p, :r, :d, :s, :f)
				""", new MapSqlParameterSource("p", p.get("id")).addValue("r", reason).addValue("d", detail)
				.addValue("s", d.approved() ? "approved" : "submitted").addValue("f", refund));
		db.update("UPDATE insurance_policies SET status = 'claimed' WHERE id = :p", new MapSqlParameterSource("p", p.get("id")));
		return Map.of("approved", d.approved(), "message", d.message());
	}
}

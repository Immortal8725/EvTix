package za.vula.api.affiliates;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import za.vula.api.domain.Order;

/**
 * Writes commissions when an order is paid and takes them back on refund. Only depends on the database so
 * the checkout and refund code can call it without a dependency loop.
 */
@Service
public class AffiliateLedger {
	private final NamedParameterJdbcTemplate db;

	public AffiliateLedger(NamedParameterJdbcTemplate db) {
		this.db = db;
	}

	/** The active affiliate row for a user who holds the affiliate role, or null. */
	public Map<String, Object> activeAffiliate(UUID userId) {
		return db.queryForList("SELECT a.id, a.share_pct, a.status FROM affiliates a JOIN users u ON u.id = a.user_id "
				+ "WHERE a.user_id = :u AND a.status = 'active' AND (',' || u.roles || ',') LIKE '%,affiliate,%'",
				new MapSqlParameterSource("u", userId)).stream().findFirst().orElse(null);
	}

	/**
	 * Called once an order is paid. Returns true when an affiliate commission was recorded (so the caller skips the
	 * buyer-referral credit for that order).
	 */
	public boolean onOrderPaid(Order order, UUID buyerId, UUID referrerId) {
		if (referrerId == null) return false;
		Map<String, Object> aff = activeAffiliate(referrerId);
		boolean self = referrerId.equals(buyerId);
		if (!AffiliateRules.earns(aff != null, self, order.getChannel(), order.getPlatformFee())) return false;
		BigDecimal share = (BigDecimal) aff.get("share_pct");
		BigDecimal amount = AffiliateRules.commission(order.getPlatformFee(), share);
		if (amount.signum() <= 0) return false;
		Integer tickets = db.queryForObject("SELECT COALESCE(SUM(quantity), 0) FROM order_items WHERE order_id = :o",
				new MapSqlParameterSource("o", order.getId()), Integer.class);
		int n = db.update("INSERT INTO affiliate_commissions (affiliate_id, order_id, event_id, kind, tickets, fee_base, share_pct, amount) "
				+ "VALUES (:a, :o, :e, 'sale', :t, :f, :s, :m) ON CONFLICT (order_id, kind) DO NOTHING",
				new MapSqlParameterSource().addValue("a", aff.get("id")).addValue("o", order.getId()).addValue("e", order.getEventId())
						.addValue("t", tickets == null ? 0 : tickets).addValue("f", order.getPlatformFee()).addValue("s", share)
						.addValue("m", amount));
		return n > 0;
	}

	/** Takes commission back when an order is refunded. */
	public void onRefund(UUID orderId) {
		List<Map<String, Object>> rows = db.queryForList("SELECT c.id, c.affiliate_id, c.event_id, c.amount, c.payout_id, p.status AS payout_status "
				+ "FROM affiliate_commissions c LEFT JOIN affiliate_payouts p ON p.id = c.payout_id "
				+ "WHERE c.order_id = :o AND c.kind = 'sale' AND c.status = 'earned'", new MapSqlParameterSource("o", orderId));
		for (Map<String, Object> c : rows) {
			MapSqlParameterSource p = new MapSqlParameterSource().addValue("id", c.get("id")).addValue("pid", c.get("payout_id"))
					.addValue("m", c.get("amount")).addValue("o", orderId).addValue("a", c.get("affiliate_id")).addValue("e", c.get("event_id"));
			Object payoutStatus = c.get("payout_status");
			if (c.get("payout_id") == null) {
				db.update("UPDATE affiliate_commissions SET status = 'reversed' WHERE id = :id", p);
			} else if ("paid".equals(payoutStatus)) {
				db.update("INSERT INTO affiliate_commissions (affiliate_id, order_id, event_id, kind, share_pct, amount) "
						+ "SELECT affiliate_id, order_id, event_id, 'clawback', share_pct, -amount FROM affiliate_commissions WHERE id = :id "
						+ "ON CONFLICT (order_id, kind) DO NOTHING", p);
			} else {
				// Still waiting in an unpaid payout: take it out of that payout.
				db.update("UPDATE affiliate_commissions SET status = 'reversed', payout_id = NULL WHERE id = :id", p);
				db.update("UPDATE affiliate_payouts SET amount = amount - :m WHERE id = :pid AND amount - :m > 0", p);
				db.update("UPDATE affiliate_payouts SET status = 'rejected', hold_reason = 'Every order in it was refunded', decided_at = NOW() "
						+ "WHERE id = :pid AND NOT EXISTS (SELECT 1 FROM affiliate_commissions WHERE payout_id = :pid)", p);
			}
		}
	}
}

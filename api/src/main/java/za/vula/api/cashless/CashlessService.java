package za.vula.api.cashless;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;
import za.vula.api.service.CatalogService;

@Service
public class CashlessService {
	private final NamedParameterJdbcTemplate db;
	private final CatalogService catalog;

	public CashlessService(NamedParameterJdbcTemplate db, CatalogService catalog) {
		this.db = db;
		this.catalog = catalog;
	}

	/** The buyer's wallet for an event. Needs a valid ticket. */
	@Transactional
	public Map<String, Object> wallet(User user, UUID eventId) {
		MapSqlParameterSource p = new MapSqlParameterSource().addValue("e", eventId).addValue("u", user.getId());
		List<UUID> ticket = db.queryForList("SELECT id FROM tickets WHERE event_id = :e AND user_id = :u AND status = 'valid' LIMIT 1", p, UUID.class);
		if (ticket.isEmpty()) throw ApiException.forbidden("You need a ticket for this event");
		db.update("""
				INSERT INTO cashless_wallets (event_id, user_id, ticket_id) VALUES (:e, :u, :t)
				ON CONFLICT (event_id, user_id) DO NOTHING
				""", p.addValue("t", ticket.get(0)));
		return db.queryForMap("SELECT id, balance_cents AS \"balanceCents\", status FROM cashless_wallets WHERE event_id = :e AND user_id = :u", p);
	}

	/** Top-up is credited only after the payment provider confirms; this records a confirmed top-up. */
	@Transactional
	public Map<String, Object> topup(User user, UUID eventId, long cents, String paymentRef) {
		Map<String, Object> w = wallet(user, eventId);
		long bal = ((Number) w.get("balanceCents")).longValue();
		String problem = CashlessRules.topupProblem(cents, bal);
		if (problem != null) throw ApiException.bad(problem);
		if (!"active".equals(w.get("status"))) throw ApiException.conflict("Wallet is not active");
		return post((UUID) w.get("id"), "topup", cents, null, null, paymentRef, false);
	}

	@Transactional
	public Map<String, Object> linkWristband(User user, UUID eventId, String tagUid) {
		UUID wallet = (UUID) wallet(user, eventId).get("id");
		String hash;
		try {
			hash = CashlessRules.hashTag(tagUid);
		} catch (IllegalArgumentException e) {
			throw ApiException.bad(e.getMessage());
		}
		try {
			db.update("INSERT INTO wristbands (wallet_id, tag_hash) VALUES (:w, :h)", new MapSqlParameterSource("w", wallet).addValue("h", hash));
		} catch (DuplicateKeyException e) {
			throw ApiException.conflict("This wristband is already linked");
		}
		return Map.of("linked", true);
	}

	/** Vendor POS charge by wristband tag. Staff must be crew on the event (checked by the caller's role + ownership). */
	@Transactional
	public Map<String, Object> charge(za.vula.api.security.AuthUser staff, UUID eventId, String tagUid, long cents, String clientRef, boolean offline, UUID vendorId) {
		za.vula.api.security.AccessPolicy.requireGateSession(staff);
		if (!za.vula.api.security.AccessPolicy.assignedTo(staff, eventId)) throw ApiException.forbidden("Not crew on this event");
		String hash;
		try {
			hash = CashlessRules.hashTag(tagUid);
		} catch (IllegalArgumentException e) {
			throw ApiException.bad(e.getMessage());
		}
		MapSqlParameterSource p = new MapSqlParameterSource("h", hash).addValue("e", eventId);
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT w.id, w.balance_cents, w.status FROM wristbands b JOIN cashless_wallets w ON w.id = b.wallet_id
				WHERE b.tag_hash = :h AND b.active AND w.event_id = :e FOR UPDATE OF w
				""", p);
		if (rows.isEmpty()) throw ApiException.notFound("Wristband not linked for this event");
		Map<String, Object> w = rows.get(0);
		UUID walletId = (UUID) w.get("id");
		if (!"active".equals(w.get("status"))) throw ApiException.conflict("Wallet is frozen");
		if (clientRef != null) {
			List<Map<String, Object>> dup = db.queryForList("SELECT id FROM cashless_ledger WHERE wallet_id = :w AND client_ref = :r",
					new MapSqlParameterSource("w", walletId).addValue("r", clientRef));
			if (!dup.isEmpty()) return Map.of("ok", true, "duplicate", true);
		}
		long offlineSpent = offline ? db.queryForObject("""
				SELECT COALESCE(SUM(amount_cents), 0) FROM cashless_ledger WHERE wallet_id = :w AND kind = 'charge' AND offline
				AND created_at > now() - interval '12 hours'
				""", new MapSqlParameterSource("w", walletId), Long.class) : 0;
		String problem = CashlessRules.chargeProblem(cents, ((Number) w.get("balance_cents")).longValue(), offline, offlineSpent);
		if (problem != null) throw ApiException.bad(problem);
		return post(walletId, "charge", cents, vendorId, staff.staffId(), clientRef, offline);
	}

	/** Refund the unused balance after the event; the wallet closes. */
	@Transactional
	public Map<String, Object> refundBalance(User user, UUID eventId) {
		Map<String, Object> w = wallet(user, eventId);
		long amount = CashlessRules.refundable(((Number) w.get("balanceCents")).longValue());
		if (amount == 0) return Map.of("refundedCents", 0);
		Map<String, Object> out = post((UUID) w.get("id"), "refund", amount, null, null, null, false);
		db.update("UPDATE cashless_wallets SET status = 'closed' WHERE id = :w", new MapSqlParameterSource("w", w.get("id")));
		return Map.of("refundedCents", amount, "balanceCents", out.get("balanceCents"));
	}

	private Map<String, Object> post(UUID wallet, String kind, long cents, UUID vendor, UUID staff, String ref, boolean offline) {
		long delta = "topup".equals(kind) ? cents : -cents;
		db.update("""
				INSERT INTO cashless_ledger (wallet_id, kind, amount_cents, vendor_id, staff_id, client_ref, offline)
				VALUES (:w, :k, :a, :v, :s, :r, :o)
				""", new MapSqlParameterSource("w", wallet).addValue("k", kind).addValue("a", cents).addValue("v", vendor)
				.addValue("s", staff).addValue("r", ref).addValue("o", offline));
		Long bal = db.queryForObject("UPDATE cashless_wallets SET balance_cents = balance_cents + :d WHERE id = :w RETURNING balance_cents",
				new MapSqlParameterSource("w", wallet).addValue("d", delta), Long.class);
		return Map.of("ok", true, "balanceCents", bal);
	}
}

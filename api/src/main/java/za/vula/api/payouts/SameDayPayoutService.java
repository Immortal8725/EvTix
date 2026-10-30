package za.vula.api.payouts;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.config.VulaProperties;
import za.vula.api.security.PiiCipher;

/**
 * Same-day and instant payouts on top of the existing payout rows. A request claims the organiser's pending payouts,
 * keeps the reserve back, writes the ledger and, when a transfer provider is live, sends the money straight away.
 * On the demo/test server the mock provider "sends" it (no money moves). Otherwise the claimed payouts are approved for today's super admin batch (manual export), so nothing is lost.
 */
@Service
public class SameDayPayoutService {
	private final NamedParameterJdbcTemplate db;
	private final VulaProperties props;
	private final TransferProvider transfers;

	public SameDayPayoutService(NamedParameterJdbcTemplate db, VulaProperties props) {
		this.db = db;
		this.props = props;
		this.transfers = TransferProvider.fromEnv();
	}

	private Map<String, Object> org(UUID userId) {
		List<Map<String, Object>> rows = db.queryForList("SELECT id, payout_schedule, payout_reserve_pct, bank_status, bank_name, "
				+ "bank_branch_code, bank_account_holder, bank_account_enc FROM organizers WHERE user_id = :u", new MapSqlParameterSource("u", userId));
		if (rows.isEmpty()) throw ApiException.forbidden("Become an organiser first");
		return rows.get(0);
	}

	private BigDecimal owed(UUID orgId) {
		BigDecimal v = db.queryForObject("SELECT COALESCE(SUM(amount - COALESCE(reserved_amount,0)),0) FROM payouts "
				+ "WHERE organizer_id = :o AND status = 'pending' AND request_id IS NULL AND kind = 'sale'", new MapSqlParameterSource("o", orgId), BigDecimal.class);
		return v == null ? BigDecimal.ZERO : v;
	}

	public Map<String, Object> view(UUID userId) {
		Map<String, Object> o = org(userId);
		UUID orgId = (UUID) o.get("id");
		BigDecimal owed = owed(orgId);
		BigDecimal pct = (BigDecimal) o.get("payout_reserve_pct");
		MapSqlParameterSource p = new MapSqlParameterSource("o", orgId);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("schedule", o.get("payout_schedule"));
		out.put("reservePct", pct);
		out.put("owed", owed);
		out.put("available", SameDayRules.available(owed, pct));
		out.put("instantFeePct", SameDayRules.INSTANT_PCT);
		out.put("instantMinFee", SameDayRules.INSTANT_MIN_FEE);
		out.put("minPayout", SameDayRules.MIN_PAYOUT);
		out.put("bankVerified", "verified".equals(o.get("bank_status")));
		out.put("provider", transfers.name());
		out.put("providerLive", transfers.live());
		out.put("dailyArrives", SameDayRules.arrives("daily", OffsetDateTime.now()));
		out.put("requests", db.queryForList("SELECT id, speed, gross, fee, net, status, provider, provider_reference AS \"providerReference\", "
				+ "created_at AS \"createdAt\" FROM payout_requests WHERE organizer_id = :o ORDER BY created_at DESC LIMIT 50", p));
		out.put("ledger", db.queryForList("SELECT entry_type AS \"type\", amount, reference, note, created_at AS \"createdAt\" "
				+ "FROM payout_ledger WHERE organizer_id = :o ORDER BY created_at DESC LIMIT 100", p));
		return out;
	}

	@Transactional
	public Map<String, Object> saveSchedule(UUID userId, Map<String, Object> body) {
		Map<String, Object> o = org(userId);
		String schedule = SameDayRules.schedule(String.valueOf(body.get("schedule")));
		BigDecimal pct = SameDayRules.reservePct(body.get("reservePct") == null ? (BigDecimal) o.get("payout_reserve_pct")
				: new BigDecimal(body.get("reservePct").toString()));
		db.update("UPDATE organizers SET payout_schedule = :s, payout_reserve_pct = :p WHERE id = :o",
				new MapSqlParameterSource("s", schedule).addValue("p", pct).addValue("o", o.get("id")));
		return view(userId);
	}

	@Transactional
	public Map<String, Object> request(UUID userId, Map<String, Object> body) {
		Map<String, Object> o = org(userId);
		UUID orgId = (UUID) o.get("id");
		// Lock the organiser row so two taps cannot pay the same money twice.
		db.queryForList("SELECT id FROM organizers WHERE id = :o FOR UPDATE", new MapSqlParameterSource("o", orgId));
		String key = body.get("idempotencyKey") == null ? null : body.get("idempotencyKey").toString();
		if (key != null) {
			Integer seen = db.queryForObject("SELECT COUNT(*) FROM payout_requests WHERE idempotency_key = :k", new MapSqlParameterSource("k", key), Integer.class);
			if (seen != null && seen > 0) return view(userId);
		}
		String speed = String.valueOf(body.getOrDefault("speed", "daily"));
		BigDecimal available = SameDayRules.available(owed(orgId), (BigDecimal) o.get("payout_reserve_pct"));
		BigDecimal gross = body.get("amount") == null ? available : new BigDecimal(body.get("amount").toString()).setScale(2, java.math.RoundingMode.DOWN);
		SameDayRules.checkRequest(speed, gross, available, "verified".equals(o.get("bank_status")) && o.get("bank_account_enc") != null);
		BigDecimal fee = SameDayRules.fee(speed, gross);
		BigDecimal net = gross.subtract(fee);
		UUID id = UUID.randomUUID();
		String ref = "AZX" + id.toString().substring(0, 8).toUpperCase();
		MapSqlParameterSource p = new MapSqlParameterSource("id", id).addValue("o", orgId).addValue("s", speed).addValue("g", gross)
				.addValue("f", fee).addValue("n", net).addValue("pv", transfers.name()).addValue("k", key)
				.addValue("at", SameDayRules.arrives(speed, OffsetDateTime.now()));
		db.update("INSERT INTO payout_requests (id, organizer_id, speed, gross, fee, net, provider, idempotency_key) "
				+ "VALUES (:id, :o, :s, :g, :f, :n, :pv, :k)", p);
		// Claim pending payouts oldest first until the gross is covered; the last one may be split.
		claim(orgId, id, gross, p);
		db.update("INSERT INTO payout_ledger (organizer_id, entry_type, amount, reference, request_id, note) VALUES "
				+ "(:o, 'request', -:g, '" + ref + "', :id, :s)", p);
		if (fee.signum() > 0) {
			db.update("INSERT INTO payout_ledger (organizer_id, entry_type, amount, reference, request_id, note) VALUES "
					+ "(:o, 'instant_fee', -:f, '" + ref + "', :id, 'Instant payout fee')", p);
		}
		if (transfers.live() || za.vula.api.payments.SimulatedPay.enabled(props)) {
			send(o, id, ref, net);
		}
		return view(userId);
	}

	private void claim(UUID orgId, UUID requestId, BigDecimal gross, MapSqlParameterSource p) {
		List<Map<String, Object>> rows = db.queryForList("SELECT id, amount - COALESCE(reserved_amount,0) AS free FROM payouts "
				+ "WHERE organizer_id = :o AND status = 'pending' AND request_id IS NULL AND kind = 'sale' ORDER BY scheduled_for, created_at FOR UPDATE", p);
		BigDecimal left = gross;
		for (Map<String, Object> r : rows) {
			if (left.signum() <= 0) break;
			BigDecimal free = (BigDecimal) r.get("free");
			MapSqlParameterSource q = new MapSqlParameterSource("id", r.get("id")).addValue("r", requestId).addValue("at", p.getValue("at"));
			if (free.compareTo(left) <= 0) {
				db.update("UPDATE payouts SET request_id = :r, status = 'approved', scheduled_for = :at WHERE id = :id", q);
				left = left.subtract(free);
			} else {
				// Split: the claimed part becomes a new approved row, the rest stays pending.
				q.addValue("take", left).addValue("nid", UUID.randomUUID());
				db.update("INSERT INTO payouts (id, organizer_id, event_id, amount, status, scheduled_for, kind, request_id, created_at) "
						+ "SELECT :nid, organizer_id, event_id, :take, 'approved', :at, kind, :r, NOW() FROM payouts WHERE id = :id", q);
				db.update("UPDATE payouts SET amount = amount - :take WHERE id = :id", q);
				left = BigDecimal.ZERO;
			}
		}
	}

	private void send(Map<String, Object> o, UUID requestId, String ref, BigDecimal net) {
		String account;
		try {
			String key = System.getenv("VULA_PII_KEY");
			account = new PiiCipher(key != null && !key.isBlank() ? key : props.jwt().secret()).decrypt((String) o.get("bank_account_enc"));
		} catch (RuntimeException e) {
			account = "";
		}
		MapSqlParameterSource p = new MapSqlParameterSource("id", requestId).addValue("o", o.get("id"));
		try {
			TransferProvider.Result r = transfers.send(new TransferProvider.Transfer(requestId.toString(), (String) o.get("bank_account_holder"),
					(String) o.get("bank_branch_code"), account, net, ref));
			p.addValue("ref", r.providerReference()).addValue("n", net);
			db.update("UPDATE payout_requests SET status = 'submitted', provider_reference = :ref, updated_at = NOW() WHERE id = :id", p);
			db.update("UPDATE payouts SET status = 'batched', bank_reference = :ref WHERE request_id = :id", p);
			db.update("INSERT INTO payout_ledger (organizer_id, entry_type, amount, reference, request_id, note) VALUES "
					+ "(:o, 'transfer', 0, :ref, :id, 'Sent to bank')", p);
		} catch (RuntimeException e) {
			// Leave the payouts approved so the next super admin batch pays them by export.
			db.update("UPDATE payout_requests SET status = 'failed', updated_at = NOW() WHERE id = :id", p);
		}
	}
}

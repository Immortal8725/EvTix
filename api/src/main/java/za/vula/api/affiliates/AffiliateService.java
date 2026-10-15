package za.vula.api.affiliates;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.admin.AdminService;
import za.vula.api.common.ApiException;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.User;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.PiiCipher;
import za.vula.api.security.StaffPermission;
import za.vula.api.service.GrowthService;

/**
 * Affiliate dashboard, bank details and payout requests, plus the super admin controls. The affiliate role itself
 * is granted by a super admin on the Roles page; every money move here is audited. Affiliates see counts and
 * amounts, never who bought.
 */
@Service
public class AffiliateService {
	private static final String AVAILABLE = "c.payout_id IS NULL AND c.status = 'earned' AND (c.kind = 'clawback' OR e.end_date_time < NOW())";
	private static final String LIVE_SALE = "c.kind = 'sale' AND c.status = 'earned' AND NOT EXISTS (SELECT 1 FROM affiliate_commissions k WHERE k.order_id = c.order_id AND k.kind = 'clawback')";
	private static final String PENDING = "c.payout_id IS NULL AND c.status = 'earned' AND c.kind = 'sale' AND e.end_date_time >= NOW()";

	private final NamedParameterJdbcTemplate db;
	private final UserRepo users;
	private final GrowthService growth;
	private final AdminService admin;
	private final VulaProperties props;

	public AffiliateService(NamedParameterJdbcTemplate db, UserRepo users, GrowthService growth, AdminService admin, VulaProperties props) {
		this.db = db;
		this.users = users;
		this.growth = growth;
		this.admin = admin;
		this.props = props;
	}

	// ---- affiliate ----

	/** The caller's affiliate row, created on first use. The controller has already checked the affiliate role. */
	private Map<String, Object> mine(User user) {
		if (!user.grantedRoles().contains("affiliate")) throw ApiException.forbidden("Only affiliates can use this");
		growth.ensureReferralCode(user);
		db.update("INSERT INTO affiliates (user_id) VALUES (:u) ON CONFLICT (user_id) DO NOTHING", new MapSqlParameterSource("u", user.getId()));
		return db.queryForMap("SELECT * FROM affiliates WHERE user_id = :u", new MapSqlParameterSource("u", user.getId()));
	}

	public Map<String, Object> dashboard(User user) {
		Map<String, Object> a = mine(user);
		MapSqlParameterSource p = new MapSqlParameterSource("a", a.get("id"));
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("code", users.findById(user.getId()).map(User::getReferralCode).orElse(user.getReferralCode()));
		out.put("status", a.get("status"));
		out.put("sharePct", a.get("share_pct"));
		out.put("clicks", a.get("clicks"));
		out.put("minPayout", AffiliateRules.MIN_PAYOUT);
		out.put("orders", count("SELECT COUNT(*) FROM affiliate_commissions c WHERE c.affiliate_id = :a AND " + LIVE_SALE, p));
		out.put("tickets", count("SELECT COALESCE(SUM(c.tickets),0) FROM affiliate_commissions c WHERE c.affiliate_id = :a AND " + LIVE_SALE, p));
		out.put("pending", sum("SELECT COALESCE(SUM(c.amount),0) FROM affiliate_commissions c JOIN events e ON e.id = c.event_id WHERE c.affiliate_id = :a AND " + PENDING, p));
		out.put("available", sum("SELECT COALESCE(SUM(c.amount),0) FROM affiliate_commissions c JOIN events e ON e.id = c.event_id WHERE c.affiliate_id = :a AND " + AVAILABLE, p));
		out.put("inPayout", sum("SELECT COALESCE(SUM(amount),0) FROM affiliate_payouts WHERE affiliate_id = :a AND status IN ('requested','approved','held')", p));
		out.put("paid", sum("SELECT COALESCE(SUM(amount),0) FROM affiliate_payouts WHERE affiliate_id = :a AND status = 'paid'", p));
		// Per event: counts and amounts only, no buyer details.
		out.put("events", db.queryForList("SELECT e.id, e.title, e.slug, e.start_date_time AS \"startDateTime\", "
				+ "COUNT(*) FILTER (WHERE " + LIVE_SALE + ") AS orders, "
				+ "COALESCE(SUM(c.tickets) FILTER (WHERE " + LIVE_SALE + "),0) AS tickets, "
				+ "COALESCE(SUM(c.amount) FILTER (WHERE c.status = 'earned'),0) AS earned "
				+ "FROM affiliate_commissions c JOIN events e ON e.id = c.event_id WHERE c.affiliate_id = :a "
				+ "GROUP BY e.id, e.title, e.slug, e.start_date_time ORDER BY e.start_date_time DESC LIMIT 50", p));
		out.put("payouts", db.queryForList("SELECT id, amount, status, hold_reason AS \"reason\", bank_reference AS \"bankReference\", "
				+ "requested_at AS \"requestedAt\", paid_at AS \"paidAt\" FROM affiliate_payouts WHERE affiliate_id = :a "
				+ "ORDER BY requested_at DESC LIMIT 20", p));
		out.put("bank", bankView(a));
		return out;
	}

	private static Map<String, Object> bankView(Map<String, Object> a) {
		Map<String, Object> b = new LinkedHashMap<>();
		b.put("status", a.get("bank_status"));
		b.put("note", a.get("bank_status_note"));
		b.put("bankName", a.get("bank_name"));
		b.put("accountType", a.get("bank_account_type"));
		b.put("holder", a.get("bank_account_holder"));
		b.put("account", a.get("bank_account_last4") == null ? null : "•••• " + a.get("bank_account_last4"));
		return b;
	}

	@Transactional
	public Map<String, Object> saveBank(User user, Map<String, Object> body) {
		Map<String, Object> a = mine(user);
		AffiliateRules.Bank b = AffiliateRules.bank(str(body, "bankName"), str(body, "branchCode"), str(body, "accountNumber"),
				str(body, "accountType"), str(body, "holder"));
		db.update("UPDATE affiliates SET bank_name = :b, bank_branch_code = :br, bank_account_type = :t, bank_account_holder = :h, "
				+ "bank_account_last4 = :l, bank_account_enc = :enc, bank_status = 'pending_check', bank_status_note = NULL, "
				+ "bank_verified_at = NULL, bank_verified_by = NULL, bank_updated_at = NOW(), updated_at = NOW() WHERE id = :id",
				new MapSqlParameterSource().addValue("b", b.bank()).addValue("br", b.branchCode()).addValue("t", b.accountType())
						.addValue("h", b.holder()).addValue("l", b.last4()).addValue("enc", pii().encrypt(b.accountNumber()))
						.addValue("id", a.get("id")));
		admin.audit(user, "affiliate.bank.save", "affiliate", (UUID) a.get("id"), Map.of("last4", b.last4()));
		return dashboard(user);
	}

	@Transactional
	public Map<String, Object> requestPayout(User user) {
		Map<String, Object> a = mine(user);
		if (!"active".equals(a.get("status"))) throw ApiException.forbidden("Your affiliate account is paused");
		MapSqlParameterSource p = new MapSqlParameterSource("a", a.get("id"));
		BigDecimal available = sum("SELECT COALESCE(SUM(c.amount),0) FROM affiliate_commissions c JOIN events e ON e.id = c.event_id WHERE c.affiliate_id = :a AND " + AVAILABLE, p);
		AffiliateRules.canRequest(available, String.valueOf(a.get("bank_status")));
		Integer open = db.queryForObject("SELECT COUNT(*) FROM affiliate_payouts WHERE affiliate_id = :a AND status IN ('requested','approved','held')", p, Integer.class);
		if (open != null && open > 0) throw ApiException.conflict("You already have a payout in progress");
		UUID id = db.queryForObject("INSERT INTO affiliate_payouts (affiliate_id, amount) VALUES (:a, :m) RETURNING id",
				new MapSqlParameterSource().addValue("a", a.get("id")).addValue("m", available), UUID.class);
		db.update("UPDATE affiliate_commissions c SET payout_id = :pid FROM events e WHERE e.id = c.event_id AND c.affiliate_id = :a AND " + AVAILABLE,
				new MapSqlParameterSource().addValue("a", a.get("id")).addValue("pid", id));
		BigDecimal linked = sum("SELECT COALESCE(SUM(amount),0) FROM affiliate_commissions WHERE payout_id = :pid", new MapSqlParameterSource("pid", id));
		if (linked.compareTo(available) != 0) {
			db.update("UPDATE affiliate_payouts SET amount = :m WHERE id = :pid", new MapSqlParameterSource().addValue("m", linked).addValue("pid", id));
		}
		admin.audit(user, "affiliate.payout.request", "affiliate_payout", id, Map.of("amount", linked));
		return dashboard(user);
	}

	/** Public, best effort: counts a visit through an affiliate link. Unknown or non-affiliate codes are ignored. */
	public void click(String code) {
		if (code == null || !code.trim().matches("[A-Za-z0-9]{3,20}")) return;
		db.update("UPDATE affiliates a SET clicks = clicks + 1 FROM users u WHERE u.id = a.user_id AND a.status = 'active' "
				+ "AND upper(u.referral_code) = upper(:c) AND (',' || u.roles || ',') LIKE '%,affiliate,%'",
				new MapSqlParameterSource("c", code.trim()));
	}

	// ---- super admin ----

	public Map<String, Object> list() {
		admin.actor(StaffPermission.PAYOUT_APPROVAL);
		db.update("INSERT INTO affiliates (user_id) SELECT id FROM users WHERE (',' || roles || ',') LIKE '%,affiliate,%' "
				+ "ON CONFLICT (user_id) DO NOTHING", Map.of());
		List<Map<String, Object>> rows = db.queryForList("SELECT a.id, u.id AS \"userId\", trim(coalesce(u.first_name,'') || ' ' || coalesce(u.last_name,'')) AS name, "
				+ "u.phone, u.referral_code AS code, a.status, a.share_pct AS \"sharePct\", a.clicks, a.bank_status AS \"bankStatus\", "
				+ "a.bank_name AS \"bankName\", a.bank_account_holder AS \"holder\", CASE WHEN a.bank_account_last4 IS NULL THEN NULL ELSE '•••• ' || a.bank_account_last4 END AS account, "
				+ "(',' || u.roles || ',') LIKE '%,affiliate,%' AS \"hasRole\", "
				+ "(SELECT COUNT(*) FROM affiliate_commissions c WHERE c.affiliate_id = a.id AND " + LIVE_SALE + ") AS orders, "
				+ "(SELECT COALESCE(SUM(c.amount),0) FROM affiliate_commissions c WHERE c.affiliate_id = a.id AND c.status = 'earned') AS earned, "
				+ "(SELECT COALESCE(SUM(p.amount),0) FROM affiliate_payouts p WHERE p.affiliate_id = a.id AND p.status = 'paid') AS paid "
				+ "FROM affiliates a JOIN users u ON u.id = a.user_id ORDER BY a.created_at", Map.of());
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("affiliates", rows);
		out.put("payouts", db.queryForList("SELECT p.id, p.amount, p.status, p.hold_reason AS reason, p.bank_reference AS \"bankReference\", "
				+ "p.requested_at AS \"requestedAt\", p.paid_at AS \"paidAt\", a.id AS \"affiliateId\", a.bank_status AS \"bankStatus\", "
				+ "trim(coalesce(u.first_name,'') || ' ' || coalesce(u.last_name,'')) AS name, "
				+ "(SELECT COUNT(*) FROM affiliate_commissions c WHERE c.payout_id = p.id) AS lines "
				+ "FROM affiliate_payouts p JOIN affiliates a ON a.id = p.affiliate_id JOIN users u ON u.id = a.user_id "
				+ "ORDER BY CASE WHEN p.status IN ('requested','held','approved') THEN 0 ELSE 1 END, p.requested_at DESC LIMIT 100", Map.of()));
		return out;
	}

	@Transactional
	public Map<String, Object> update(UUID id, Map<String, Object> body) {
		User me = admin.actor(StaffPermission.PAYOUT_APPROVAL);
		Map<String, Object> changes = new LinkedHashMap<>();
		if (body.get("sharePct") != null) changes.put("share_pct", AffiliateRules.share(body.get("sharePct")));
		if (body.get("status") != null) changes.put("status", AffiliateRules.status(body.get("status")));
		if (changes.isEmpty()) throw ApiException.bad("Nothing to change");
		MapSqlParameterSource p = new MapSqlParameterSource("id", id);
		StringBuilder set = new StringBuilder("updated_at = NOW()");
		changes.forEach((k, v) -> {
			set.append(", ").append(k).append(" = :").append(k);
			p.addValue(k, v);
		});
		if (db.update("UPDATE affiliates SET " + set + " WHERE id = :id", p) == 0) throw ApiException.notFound("Affiliate not found");
		admin.audit(me, "affiliate.update", "affiliate", id, Map.copyOf(changes));
		return list();
	}

	@Transactional
	public Map<String, Object> decideBank(UUID id, boolean verify, String reason) {
		User me = admin.actor(StaffPermission.PAYOUT_APPROVAL);
		String note = verify ? null : AffiliateRules.reason(reason, "reason");
		int n = db.update("UPDATE affiliates SET bank_status = :s, bank_status_note = :n, bank_verified_at = CASE WHEN :v THEN NOW() END, "
				+ "bank_verified_by = CASE WHEN :v THEN CAST(:me AS uuid) END, updated_at = NOW() WHERE id = :id AND bank_status = 'pending_check'",
				new MapSqlParameterSource().addValue("s", verify ? "verified" : "rejected").addValue("n", note).addValue("v", verify)
						.addValue("me", me.getId().toString()).addValue("id", id));
		if (n == 0) throw ApiException.conflict("That bank account is not waiting for a check");
		admin.audit(me, verify ? "affiliate.bank.verify" : "affiliate.bank.reject", "affiliate", id, note == null ? Map.of() : Map.of("reason", note));
		return list();
	}

	@Transactional
	public Map<String, Object> decidePayout(UUID id, String action, Map<String, Object> body) {
		User me = admin.actor(StaffPermission.PAYOUT_APPROVAL);
		Map<String, Object> row = db.queryForList("SELECT p.status, a.bank_status FROM affiliate_payouts p JOIN affiliates a ON a.id = p.affiliate_id "
				+ "WHERE p.id = :id FOR UPDATE OF p", new MapSqlParameterSource("id", id)).stream().findFirst()
				.orElseThrow(() -> ApiException.notFound("Payout not found"));
		String next = AffiliateRules.next(String.valueOf(row.get("status")), action);
		if (("approved".equals(next) || "paid".equals(next)) && !"verified".equals(row.get("bank_status"))) {
			throw ApiException.bad("Verify the affiliate's bank account first");
		}
		MapSqlParameterSource p = new MapSqlParameterSource().addValue("id", id).addValue("s", next).addValue("me", me.getId());
		Map<String, Object> detail = new LinkedHashMap<>(Map.of("from", row.get("status"), "to", next));
		switch (action) {
			case "hold", "reject" -> {
				String reason = AffiliateRules.reason(str(body, "reason"), "reason");
				p.addValue("r", reason);
				detail.put("reason", reason);
				db.update("UPDATE affiliate_payouts SET status = :s, hold_reason = :r, decided_by = :me, decided_at = NOW() WHERE id = :id", p);
				if ("reject".equals(action)) {
					db.update("UPDATE affiliate_commissions SET payout_id = NULL WHERE payout_id = :id", p);
				}
			}
			case "paid" -> {
				String ref = AffiliateRules.bankReference(str(body, "bankReference"));
				p.addValue("ref", ref);
				detail.put("bankReference", ref);
				db.update("UPDATE affiliate_payouts SET status = :s, bank_reference = :ref, decided_by = :me, decided_at = NOW(), paid_at = NOW() WHERE id = :id", p);
			}
			default -> db.update("UPDATE affiliate_payouts SET status = :s, hold_reason = NULL, decided_by = :me, decided_at = NOW() WHERE id = :id", p);
		}
		admin.audit(me, "affiliate.payout." + action, "affiliate_payout", id, detail);
		return list();
	}

	private long count(String sql, MapSqlParameterSource p) {
		Long n = db.queryForObject(sql, p, Long.class);
		return n == null ? 0 : n;
	}

	private BigDecimal sum(String sql, MapSqlParameterSource p) {
		BigDecimal v = db.queryForObject(sql, p, BigDecimal.class);
		return v == null ? BigDecimal.ZERO : v;
	}

	private PiiCipher pii() {
		String key = System.getenv("VULA_PII_KEY");
		return new PiiCipher(key != null && !key.isBlank() ? key : props.jwt().secret());
	}

	private static String str(Map<String, Object> body, String k) {
		return body == null || body.get(k) == null ? null : body.get(k).toString();
	}
}

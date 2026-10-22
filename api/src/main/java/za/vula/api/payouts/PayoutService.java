package za.vula.api.payouts;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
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
import za.vula.api.security.PiiCipher;
import za.vula.api.security.StaffPermission;

/**
 * Organiser bank details and payout batches. No money moves here: a batch is exported for the bank, or submitted to a
 * payout provider only when one is wired AND VULA_PAYOUTS_LIVE=true. Every super admin step is audited.
 */
@Service
public class PayoutService {
	private final NamedParameterJdbcTemplate db;
	private final AdminService admin;
	private final VulaProperties props;
	private final PayoutProvider provider;

	public PayoutService(NamedParameterJdbcTemplate db, AdminService admin, VulaProperties props) {
		this.db = db;
		this.admin = admin;
		this.props = props;
		this.provider = new PayoutProvider.Disabled();
	}

	static boolean liveFlag() {
		return "true".equalsIgnoreCase(System.getenv("VULA_PAYOUTS_LIVE"));
	}

	private PiiCipher pii() {
		String key = System.getenv("VULA_PII_KEY");
		return new PiiCipher(key != null && !key.isBlank() ? key : props.jwt().secret());
	}

	// ---------- Organiser ----------

	private Map<String, Object> organiserRow(UUID userId) {
		List<Map<String, Object>> rows = db.queryForList("SELECT id, business_name, status, bank_name, bank_account_last4, "
				+ "bank_account_holder, bank_branch_code, bank_account_type, bank_status, bank_status_note, bank_updated_at "
				+ "FROM organizers WHERE user_id = :u", new MapSqlParameterSource("u", userId));
		if (rows.isEmpty()) throw ApiException.forbidden("Become an organiser first");
		return rows.get(0);
	}

	public Map<String, Object> organiserView(UUID userId) {
		Map<String, Object> o = organiserRow(userId);
		UUID orgId = (UUID) o.get("id");
		Map<String, Object> bank = new LinkedHashMap<>();
		bank.put("bankName", o.get("bank_name"));
		bank.put("account", BankRules.mask((String) o.get("bank_account_last4")));
		bank.put("holder", o.get("bank_account_holder"));
		bank.put("branchCode", o.get("bank_branch_code"));
		bank.put("accountType", o.get("bank_account_type"));
		bank.put("status", o.get("bank_status"));
		bank.put("note", o.get("bank_status_note"));
		bank.put("updatedAt", o.get("bank_updated_at"));
		MapSqlParameterSource p = new MapSqlParameterSource("o", orgId);
		List<Map<String, Object>> totals = db.queryForList("SELECT status, COUNT(*) AS count, COALESCE(SUM(amount),0) AS amount "
				+ "FROM payouts WHERE organizer_id = :o GROUP BY status", p);
		List<Map<String, Object>> list = db.queryForList("SELECT p.id, p.amount, p.status, p.kind, p.scheduled_for AS \"scheduledFor\", "
				+ "p.paid_at AS \"paidAt\", p.hold_reason AS \"holdReason\", p.bank_reference AS \"bankReference\", e.title AS \"eventTitle\" "
				+ "FROM payouts p LEFT JOIN events e ON e.id = p.event_id WHERE p.organizer_id = :o "
				+ "ORDER BY p.scheduled_for DESC LIMIT 200", p);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("bank", bank);
		out.put("banks", BankRules.UNIVERSAL_BRANCH.keySet().stream().sorted().toList());
		out.put("totals", totals);
		out.put("payouts", list);
		out.put("providerLive", liveFlag() && provider.live());
		return out;
	}

	/**
	 * Per-event statement for the organiser: what sold, Azantix fees, refunds, and every payout with its date and status.
	 * Payout rule shown to organisers: 80% of ticket revenue lands {rollingHours}h after each sale (once bank details are
	 * verified); the 20% reserve is released 48h after the event ends, after refunds and chargebacks.
	 */
	public Map<String, Object> statement(UUID userId, UUID eventId) {
		Map<String, Object> o = organiserRow(userId);
		MapSqlParameterSource p = new MapSqlParameterSource("o", o.get("id")).addValue("e", eventId);
		String only = eventId == null ? "" : " AND e.id = :e";
		List<Map<String, Object>> rows = db.queryForList("SELECT e.id AS \"eventId\", e.title, e.start_date_time AS \"startDateTime\", e.status, "
				+ "COALESCE((SELECT SUM(x.subtotal) FROM orders x WHERE x.event_id = e.id AND x.status IN ('paid','refunded')),0) AS gross, "
				+ "COALESCE((SELECT SUM(x.platform_fee) FROM orders x WHERE x.event_id = e.id AND x.status = 'paid'),0) AS fees, "
				+ "COALESCE((SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status IN ('valid','used')),0) AS \"ticketsSold\", "
				+ "COALESCE((SELECT SUM(r.amount) FROM refunds r JOIN orders x ON x.id = r.order_id WHERE x.event_id = e.id),0) AS refunds, "
				+ "COALESCE((SELECT SUM(x.subtotal) FROM orders x WHERE x.event_id = e.id AND x.status = 'refunded'),0) AS \"refundedRevenue\", "
				+ "COALESCE((SELECT SUM(y.amount) FROM payouts y WHERE y.event_id = e.id AND y.status = 'paid'),0) AS paid, "
				+ "COALESCE((SELECT SUM(y.amount) FROM payouts y WHERE y.event_id = e.id AND y.status IN ('pending','approved','scheduled') AND y.kind <> 'reserve'),0) AS upcoming, "
				+ "COALESCE((SELECT SUM(y.amount) FROM payouts y WHERE y.event_id = e.id AND y.kind = 'reserve' AND y.status <> 'paid'),0) AS reserve, "
				+ "COALESCE((SELECT SUM(y.amount) FROM payouts y WHERE y.event_id = e.id AND y.status = 'held'),0) AS held, "
				+ "COALESCE((SELECT SUM(x.total) FROM orders x WHERE x.event_id = e.id AND x.channel = 'door' AND x.status = 'door_cash'),0) AS \"boxOfficeCash\", "
				+ "COALESCE((SELECT SUM(x.total) FROM orders x WHERE x.event_id = e.id AND x.channel = 'door' AND x.door_tender = 'card' AND x.status = 'paid'),0) AS \"boxOfficeCard\", "
				+ "(SELECT MIN(y.scheduled_for) FROM payouts y WHERE y.event_id = e.id AND y.status IN ('pending','approved','scheduled')) AS \"nextPayoutAt\" "
				+ "FROM events e WHERE e.organizer_id = :o" + only + " ORDER BY e.start_date_time DESC LIMIT 100", p);
		for (Map<String, Object> r : rows) {
			java.math.BigDecimal gross = (java.math.BigDecimal) r.get("gross");
			java.math.BigDecimal refunded = (java.math.BigDecimal) r.get("refundedRevenue");
			r.put("net", gross.subtract(refunded));
		}
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("organiser", o.get("business_name"));
		out.put("events", rows);
		out.put("rules", List.of(
				"80% of ticket revenue is paid " + props.payout().rollingHours() + " hours after each sale, once your bank account is verified.",
				"The 20% reserve is paid 48 hours after the event ends, after refunds and chargebacks.",
				"If an event is cancelled, payouts pause and buyers are refunded in full first.",
				"Box office cash is collected by your team at the door. It is listed for reconciliation but is not paid out by Azantix.",
				"Azantix fees are paid by the buyer and are not taken from your ticket price unless you chose to absorb them."));
		out.put("bankVerified", "verified".equals(o.get("bank_status")));
		out.put("generatedAt", java.time.OffsetDateTime.now());
		return out;
	}

	public static String statementCsv(Map<String, Object> s) {
		StringBuilder b = new StringBuilder("event,start,status,tickets_sold,gross,refunds,net,fees_paid_by_buyers,paid_out,upcoming,reserve,held,next_payout,box_office_cash,box_office_card\n");
		@SuppressWarnings("unchecked")
		List<Map<String, Object>> rows = (List<Map<String, Object>>) s.get("events");
		for (Map<String, Object> r : rows) {
			b.append(csv(r.get("title"))).append(',').append(csv(r.get("startDateTime"))).append(',').append(csv(r.get("status")))
					.append(',').append(csv(r.get("ticketsSold"))).append(',').append(csv(r.get("gross"))).append(',')
					.append(csv(r.get("refunds"))).append(',').append(csv(r.get("net"))).append(',').append(csv(r.get("fees")))
					.append(',').append(csv(r.get("paid"))).append(',').append(csv(r.get("upcoming"))).append(',')
					.append(csv(r.get("reserve"))).append(',').append(csv(r.get("held"))).append(',').append(csv(r.get("nextPayoutAt")))
					.append(',').append(csv(r.get("boxOfficeCash"))).append(',').append(csv(r.get("boxOfficeCard")))
					.append('\n');
		}
		return b.toString();
	}

	static String csv(Object v) {
		String t = v == null ? "" : String.valueOf(v);
		// Stop spreadsheet formula injection, then quote.
		if (!t.isEmpty() && "=+-@".indexOf(t.charAt(0)) >= 0 && !t.matches("-?[0-9.]+")) t = "'" + t;
		return "\"" + t.replace("\"", "\"\"") + "\"";
	}

	@Transactional
	public Map<String, Object> saveBank(UUID userId, Map<String, Object> body) {
		Map<String, Object> o = organiserRow(userId);
		BankRules.Checked c = BankRules.check(s(body, "bankName"), s(body, "branchCode"), s(body, "accountNumber"),
				s(body, "accountType"), s(body, "accountHolder"));
		db.update("UPDATE organizers SET bank_name = :b, bank_branch_code = :br, bank_account_last4 = :l4, bank_account_enc = :enc, "
				+ "bank_account_type = :t, bank_account_holder = :h, bank_status = 'pending_check', bank_status_note = NULL, "
				+ "bank_updated_at = NOW(), bank_verified_at = NULL, bank_verified_by = NULL WHERE id = :id",
				new MapSqlParameterSource().addValue("b", display(c.bank())).addValue("br", c.branchCode()).addValue("l4", c.last4())
						.addValue("enc", pii().encrypt(c.accountNumber())).addValue("t", c.accountType())
						.addValue("h", c.holder()).addValue("id", o.get("id")));
		db.update("INSERT INTO audit_trail (user_id, action, entity_type, entity_id, detail) VALUES (:u, 'bank.update', 'organizer', :e, "
				+ "CAST(:d AS jsonb))", new MapSqlParameterSource().addValue("u", userId).addValue("e", o.get("id"))
						.addValue("d", "{\"last4\":\"" + c.last4() + "\"}"));
		return organiserView(userId);
	}

	static String display(String bank) {
		return switch (bank) {
			case "fnb" -> "FNB";
			case "absa" -> "Absa";
			case "tymebank" -> "TymeBank";
			default -> {
				StringBuilder sb = new StringBuilder();
				for (String w : bank.split(" ")) sb.append(sb.length() > 0 ? " " : "").append(Character.toUpperCase(w.charAt(0))).append(w.substring(1));
				yield sb.toString();
			}
		};
	}

	// ---------- Super admin: bank checks ----------

	public List<Map<String, Object>> bankQueue(String status) {
		admin.actor(StaffPermission.PAYOUT_APPROVAL);
		String st = status == null || status.isBlank() ? "pending_check" : status;
		return db.queryForList("SELECT id, business_name AS \"organiser\", bank_name AS \"bankName\", bank_branch_code AS \"branchCode\", "
				+ "bank_account_type AS \"accountType\", bank_account_holder AS \"holder\", '•••• ' || bank_account_last4 AS \"account\", "
				+ "bank_status AS \"status\", bank_status_note AS \"note\", bank_updated_at AS \"updatedAt\" FROM organizers "
				+ "WHERE (:s = 'all' OR bank_status = :s) ORDER BY bank_updated_at DESC NULLS LAST LIMIT 200",
				new MapSqlParameterSource("s", st));
	}

	@Transactional
	public Map<String, Object> decideBank(UUID organizerId, boolean verify, String reason) {
		User me = admin.actor(StaffPermission.PAYOUT_APPROVAL);
		if (!verify && (reason == null || reason.isBlank())) throw ApiException.bad("Say why the bank details were rejected");
		int n = db.update("UPDATE organizers SET bank_status = :s, bank_status_note = :r, bank_verified_at = CASE WHEN :v THEN NOW() END, "
				+ "bank_verified_by = CASE WHEN :v THEN CAST(:me AS uuid) END WHERE id = :id AND bank_status = 'pending_check'",
				new MapSqlParameterSource().addValue("s", verify ? "verified" : "rejected").addValue("r", reason)
						.addValue("v", verify).addValue("me", me.getId().toString()).addValue("id", organizerId));
		if (n == 0) throw ApiException.bad("Only bank details waiting for a check can be decided");
		admin.audit(me, verify ? "bank.verify" : "bank.reject", "organizer", organizerId, reason == null ? Map.of() : Map.of("reason", reason));
		return Map.of("status", verify ? "verified" : "rejected");
	}

	// ---------- Super admin: batches ----------

	public List<Map<String, Object>> batches() {
		admin.actor(StaffPermission.PAYOUT_APPROVAL);
		return db.queryForList("SELECT id, reference, status, provider, payout_count AS \"count\", total, created_at AS \"createdAt\", "
				+ "exported_at AS \"exportedAt\", completed_at AS \"completedAt\" FROM payout_batches ORDER BY created_at DESC LIMIT 100", Map.of());
	}

	/** Counts what a new batch would pick up, and what is blocked by unverified bank details. */
	public Map<String, Object> readiness() {
		admin.actor(StaffPermission.PAYOUT_APPROVAL);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("ready", db.queryForMap("SELECT COUNT(*) AS count, COALESCE(SUM(p.amount),0) AS amount FROM payouts p "
				+ "JOIN organizers o ON o.id = p.organizer_id WHERE p.status = 'approved' AND p.batch_id IS NULL "
				+ "AND p.scheduled_for <= NOW() AND o.bank_status = 'verified' AND o.bank_account_enc IS NOT NULL", Map.of()));
		out.put("blockedByBank", db.queryForMap("SELECT COUNT(*) AS count, COALESCE(SUM(p.amount),0) AS amount FROM payouts p "
				+ "JOIN organizers o ON o.id = p.organizer_id WHERE p.status = 'approved' AND p.batch_id IS NULL "
				+ "AND (o.bank_status <> 'verified' OR o.bank_account_enc IS NULL)", Map.of()));
		out.put("banksToCheck", db.queryForObject("SELECT COUNT(*) FROM organizers WHERE bank_status = 'pending_check'", Map.of(), Long.class));
		out.put("providerLive", liveFlag() && provider.live());
		out.put("provider", provider.name());
		return out;
	}

	@Transactional
	public Map<String, Object> createBatch() {
		User me = admin.actor(StaffPermission.PAYOUT_APPROVAL);
		String ref = "PB" + OffsetDateTime.now(ZoneId.of("Africa/Johannesburg")).format(DateTimeFormatter.ofPattern("yyMMddHHmmss"));
		UUID id = db.queryForObject("INSERT INTO payout_batches (reference, created_by, provider) VALUES (:r, :u, :p) RETURNING id",
				new MapSqlParameterSource().addValue("r", ref).addValue("u", me.getId()).addValue("p", provider.name()), UUID.class);
		int n = db.update("UPDATE payouts p SET batch_id = :b, status = 'batched' FROM organizers o WHERE o.id = p.organizer_id "
				+ "AND p.status = 'approved' AND p.batch_id IS NULL AND p.scheduled_for <= NOW() AND o.bank_status = 'verified' "
				+ "AND o.bank_account_enc IS NOT NULL", new MapSqlParameterSource("b", id));
		if (n == 0) throw ApiException.bad("Nothing is ready: approve payouts and verify the organisers' bank details first");
		db.update("UPDATE payout_batches SET payout_count = :n, total = (SELECT COALESCE(SUM(amount),0) FROM payouts WHERE batch_id = :b) "
				+ "WHERE id = :b", new MapSqlParameterSource().addValue("n", n).addValue("b", id));
		admin.audit(me, "payout.batch.create", "payout_batch", id, Map.of("count", n, "reference", ref));
		return batch(id);
	}

	public Map<String, Object> batch(UUID id) {
		admin.actor(StaffPermission.PAYOUT_APPROVAL);
		List<Map<String, Object>> b = db.queryForList("SELECT id, reference, status, provider, payout_count AS \"count\", total, "
				+ "created_at AS \"createdAt\", exported_at AS \"exportedAt\", completed_at AS \"completedAt\" FROM payout_batches WHERE id = :id",
				new MapSqlParameterSource("id", id));
		if (b.isEmpty()) throw ApiException.notFound("Batch not found");
		Map<String, Object> out = new LinkedHashMap<>(b.get(0));
		out.put("lines", db.queryForList("SELECT p.id, p.amount, p.status, o.business_name AS \"organiser\", o.bank_name AS \"bankName\", "
				+ "'•••• ' || o.bank_account_last4 AS \"account\", e.title AS \"eventTitle\" FROM payouts p JOIN organizers o ON o.id = p.organizer_id "
				+ "LEFT JOIN events e ON e.id = p.event_id WHERE p.batch_id = :id ORDER BY o.business_name", new MapSqlParameterSource("id", id)));
		return out;
	}

	private List<PayoutProvider.PayoutLine> lines(UUID batchId, String ref) {
		PiiCipher c = pii();
		List<PayoutProvider.PayoutLine> out = new ArrayList<>();
		for (Map<String, Object> r : db.queryForList("SELECT p.id, p.amount, o.business_name, o.bank_account_holder, o.bank_name, "
				+ "o.bank_branch_code, o.bank_account_enc, o.bank_account_type FROM payouts p JOIN organizers o ON o.id = p.organizer_id "
				+ "WHERE p.batch_id = :b ORDER BY o.business_name", new MapSqlParameterSource("b", batchId))) {
			out.add(new PayoutProvider.PayoutLine(r.get("id").toString(), (String) r.get("business_name"),
					(String) r.get("bank_account_holder"), (String) r.get("bank_name"), (String) r.get("bank_branch_code"),
					c.decrypt((String) r.get("bank_account_enc")), (String) r.get("bank_account_type"), (BigDecimal) r.get("amount"),
					PayoutExport.reference(ref)));
		}
		return out;
	}

	/** The CSV holds full account numbers, so it is super admin only and every download is audited. */
	@Transactional
	public Map<String, Object> export(UUID id) {
		User me = admin.actor(StaffPermission.PAYOUT_APPROVAL);
		Map<String, Object> b = batch(id);
		String st = (String) b.get("status");
		if (!"draft".equals(st) && !"exported".equals(st)) throw ApiException.bad("This batch is already " + st);
		String ref = (String) b.get("reference");
		String csv = PayoutExport.csv(ref, lines(id, ref));
		db.update("UPDATE payout_batches SET status = 'exported', exported_at = COALESCE(exported_at, NOW()) WHERE id = :id",
				new MapSqlParameterSource("id", id));
		admin.audit(me, "payout.batch.export", "payout_batch", id, Map.of("reference", ref));
		return Map.of("filename", "azantix-payouts-" + ref + ".csv", "csv", csv);
	}

	@Transactional
	public Map<String, Object> submit(UUID id) {
		User me = admin.actor(StaffPermission.PAYOUT_APPROVAL);
		if (!liveFlag() || !provider.live()) {
			throw ApiException.bad("Payout provider isn't switched on. Export the batch and pay it from the bank instead.");
		}
		Map<String, Object> b = batch(id);
		if (!"draft".equals(b.get("status")) && !"exported".equals(b.get("status"))) throw ApiException.bad("This batch is already " + b.get("status"));
		String ref = (String) b.get("reference");
		String providerRef = provider.submit(ref, lines(id, ref));
		db.update("UPDATE payout_batches SET status = 'submitted', submitted_at = NOW() WHERE id = :id", new MapSqlParameterSource("id", id));
		admin.audit(me, "payout.batch.submit", "payout_batch", id, Map.of("providerReference", providerRef));
		return batch(id);
	}

	/**
	 * After the bank has actually paid an exported batch, a super admin records the bank's reference. This is
	 * reconciliation, not a shortcut: it needs an exported batch and a reference, and it is audited.
	 */
	@Transactional
	public Map<String, Object> confirmPaid(UUID id, String bankReference) {
		User me = admin.actor(StaffPermission.PAYOUT_APPROVAL);
		String r = bankReference == null ? "" : bankReference.trim();
		if (!r.matches("[A-Za-z0-9 /_-]{4,80}")) throw ApiException.bad("Enter the bank's payment reference");
		int n = db.update("UPDATE payout_batches SET status = 'paid', completed_at = NOW() WHERE id = :id AND status = 'exported'",
				new MapSqlParameterSource("id", id));
		if (n == 0) throw ApiException.bad("Only an exported batch can be confirmed as paid");
		db.update("UPDATE payouts SET status = 'paid', paid_at = NOW(), bank_reference = :r WHERE batch_id = :id",
				new MapSqlParameterSource().addValue("r", r).addValue("id", id));
		admin.audit(me, "payout.batch.paid", "payout_batch", id, Map.of("bankReference", r));
		return batch(id);
	}

	/** Cancels a draft or exported batch and returns its payouts to the approved queue. */
	@Transactional
	public Map<String, Object> cancel(UUID id) {
		User me = admin.actor(StaffPermission.PAYOUT_APPROVAL);
		int n = db.update("UPDATE payout_batches SET status = 'cancelled', completed_at = NOW() WHERE id = :id AND status IN ('draft','exported')",
				new MapSqlParameterSource("id", id));
		if (n == 0) throw ApiException.bad("Only a draft or exported batch can be cancelled");
		db.update("UPDATE payouts SET status = 'approved', batch_id = NULL WHERE batch_id = :id", new MapSqlParameterSource("id", id));
		admin.audit(me, "payout.batch.cancel", "payout_batch", id, Map.of());
		return Map.of("status", "cancelled");
	}

	private static String s(Map<String, Object> body, String k) {
		return body == null || body.get(k) == null ? null : body.get(k).toString();
	}
}

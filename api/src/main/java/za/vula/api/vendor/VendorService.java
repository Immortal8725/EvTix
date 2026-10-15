package za.vula.api.vendor;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.common.CrewRules;
import za.vula.api.common.VendorRules;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;
import za.vula.api.service.NotifyService;

/**
 * The vendor portal: profile, open briefs, my bids, awarded work and milestone payments.
 * Privacy: a vendor never sees other vendors' names or amounts, only how many bids a brief has. The organiser's phone
 * number is shown to a vendor only once their bid is awarded. Roles are enforced in the controller (VENDOR) and the
 * service also requires a vendor profile and a granted vendor role.
 */
@Service
public class VendorService {
	private final NamedParameterJdbcTemplate db;
	private final UserRepo users;
	private final NotifyService notify;

	public VendorService(NamedParameterJdbcTemplate db, UserRepo users, NotifyService notify) {
		this.db = db;
		this.users = users;
		this.notify = notify;
	}

	private static MapSqlParameterSource p(String k, Object v) {
		return new MapSqlParameterSource(k, v);
	}

	private UUID me() {
		AuthUser au = AuthUser.current();
		CrewRules.rejectGate(au.isStaff());
		return au.id();
	}

	Map<String, Object> myVendor(UUID userId) {
		List<Map<String, Object>> r = db.queryForList("SELECT v.*, u.roles AS user_roles FROM service_vendors v JOIN users u ON u.id = v.user_id "
				+ "WHERE v.user_id = :u", p("u", userId));
		if (r.isEmpty()) throw ApiException.notFound("Register as a vendor first");
		Map<String, Object> v = r.get(0);
		String roles = v.get("user_roles") == null ? "" : v.get("user_roles").toString();
		if (!List.of(roles.split(",")).contains("vendor")) {
			throw ApiException.forbidden("Your vendor account is waiting for approval");
		}
		return v;
	}

	// ---------- Profile and overview ----------

	public Map<String, Object> overview() {
		Map<String, Object> v = myVendor(me());
		UUID vid = (UUID) v.get("id");
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("profile", profileView(v));
		Map<String, Object> c = db.queryForMap("""
				SELECT
				  (SELECT COUNT(*) FROM service_jobs j WHERE j.status = 'open' AND j.trade = :t) AS open_briefs,
				  (SELECT COUNT(*) FROM service_bids b WHERE b.vendor_id = :v AND b.status = 'submitted') AS live_bids,
				  (SELECT COUNT(*) FROM service_bids b WHERE b.vendor_id = :v AND b.status = 'awarded') AS awarded,
				  (SELECT COALESCE(SUM(m.amount), 0) FROM service_milestones m JOIN service_jobs j ON j.id = m.job_id
				     JOIN service_bids b ON b.id = j.awarded_bid_id WHERE b.vendor_id = :v AND m.status <> 'released') AS held,
				  (SELECT COALESCE(SUM(m.amount), 0) FROM service_milestones m JOIN service_jobs j ON j.id = m.job_id
				     JOIN service_bids b ON b.id = j.awarded_bid_id WHERE b.vendor_id = :v AND m.status = 'released') AS released
				""", new MapSqlParameterSource("v", vid).addValue("t", v.get("trade")));
		out.put("openBriefs", ((Number) c.get("open_briefs")).intValue());
		out.put("liveBids", ((Number) c.get("live_bids")).intValue());
		out.put("awarded", ((Number) c.get("awarded")).intValue());
		out.put("escrowHeld", c.get("held"));
		out.put("released", c.get("released"));
		return out;
	}

	public static Map<String, Object> trades() {
		return Map.of("trades", VendorRules.TRADES.entrySet().stream().map(e -> Map.of("id", e.getKey(), "label", e.getValue())).toList());
	}

	@Transactional
	public Map<String, Object> saveProfile(Map<String, Object> body) {
		Map<String, Object> v = myVendor(me());
		var params = new MapSqlParameterSource("id", v.get("id"))
				.addValue("name", VendorRules.name(body.getOrDefault("businessName", v.get("business_name"))))
				.addValue("trade", VendorRules.trade(body.getOrDefault("trade", v.get("trade"))))
				.addValue("city", VendorRules.text(body.get("city"), 100))
				.addValue("area", VendorRules.text(body.get("area"), 100))
				.addValue("about", VendorRules.text(body.get("about"), 1000))
				.addValue("web", VendorRules.website(body.get("website")))
				.addValue("team", VendorRules.teamSize(body.get("teamSize")))
				.addValue("vat", VendorRules.vat(body.get("vatNumber")));
		db.update("UPDATE service_vendors SET business_name = :name, trade = :trade, city = :city, area = :area, about = :about, "
				+ "website = :web, team_size = :team, vat_number = :vat, updated_at = NOW() WHERE id = :id", params);
		return overview();
	}

	private Map<String, Object> profileView(Map<String, Object> v) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", v.get("id"));
		m.put("businessName", v.get("business_name"));
		m.put("trade", v.get("trade"));
		m.put("tradeLabel", VendorRules.TRADES.getOrDefault((String) v.get("trade"), (String) v.get("trade")));
		m.put("city", v.get("city"));
		m.put("area", v.get("area"));
		m.put("about", v.get("about"));
		m.put("website", v.get("website"));
		m.put("teamSize", v.get("team_size"));
		m.put("vatNumber", v.get("vat_number"));
		m.put("verified", v.get("verified"));
		return m;
	}

	// ---------- Briefs and bids ----------

	public Map<String, Object> briefs(String trade) {
		Map<String, Object> v = myVendor(me());
		String t = trade == null || trade.isBlank() ? null : VendorRules.trade(trade);
		var rows = db.queryForList("""
				SELECT j.id, j.title, j.trade, j.budget, j.description, j.status, j.created_at,
				       e.title AS event_title, e.start_date_time, e.city, o.business_name AS organiser,
				       (SELECT COUNT(*) FROM service_bids b WHERE b.job_id = j.id AND b.status IN ('submitted','awarded')) AS bid_count,
				       mb.id AS my_bid_id, mb.amount AS my_amount, mb.status AS my_status
				FROM service_jobs j
				JOIN organizers o ON o.id = j.organizer_id
				LEFT JOIN events e ON e.id = j.event_id
				LEFT JOIN service_bids mb ON mb.job_id = j.id AND mb.vendor_id = :v AND mb.status IN ('submitted','awarded')
				WHERE j.status = 'open' AND (CAST(:t AS VARCHAR) IS NULL OR j.trade = :t)
				ORDER BY (j.trade = :mine) DESC, j.created_at DESC
				LIMIT 100
				""", new MapSqlParameterSource("v", v.get("id")).addValue("t", t).addValue("mine", v.get("trade")));
		return Map.of("briefs", rows.stream().map(VendorService::briefView).toList(), "myTrade", v.get("trade"));
	}

	static Map<String, Object> briefView(Map<String, Object> r) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", r.get("id"));
		m.put("title", r.get("title"));
		m.put("trade", r.get("trade"));
		m.put("tradeLabel", VendorRules.TRADES.getOrDefault((String) r.get("trade"), (String) r.get("trade")));
		m.put("budget", r.get("budget"));
		m.put("description", r.get("description") == null ? "" : r.get("description"));
		m.put("status", r.get("status"));
		m.put("eventTitle", r.get("event_title"));
		m.put("eventStart", r.get("start_date_time"));
		m.put("city", r.get("city"));
		m.put("organiser", r.get("organiser"));
		m.put("bidCount", ((Number) r.get("bid_count")).intValue());
		if (r.get("my_bid_id") != null) {
			m.put("myBid", Map.of("id", r.get("my_bid_id"), "amount", r.get("my_amount"), "status", r.get("my_status")));
		}
		return m;
	}

	@Transactional
	public Map<String, Object> placeBid(UUID jobId, Map<String, Object> body) {
		Map<String, Object> v = myVendor(me());
		Map<String, Object> job = job(jobId);
		if (!"open".equals(job.get("status"))) throw ApiException.bad("This brief is closed");
		BigDecimal amount = VendorRules.amount(body.get("amount"), "Your quote");
		String note = VendorRules.text(body.get("note"), 500);
		UUID id = UUID.randomUUID();
		try {
			db.update("INSERT INTO service_bids (id, job_id, vendor_id, amount, note, status, created_at) "
					+ "VALUES (:id, :j, :v, :a, :n, 'submitted', NOW())", new MapSqlParameterSource("id", id).addValue("j", jobId)
					.addValue("v", v.get("id")).addValue("a", amount).addValue("n", note == null ? "" : note));
		} catch (DuplicateKeyException e) {
			throw ApiException.conflict("You already quoted on this brief. Edit your bid instead.");
		}
		organiserUser(job).ifPresent(u -> notify.whatsapp(u, "vendor_bid",
				v.get("business_name") + " quoted on \"" + job.get("title") + "\". Compare quotes on your Azantix vendor briefs."));
		return Map.of("id", id, "status", "submitted", "amount", amount);
	}

	public Map<String, Object> myBids() {
		Map<String, Object> v = myVendor(me());
		var rows = db.queryForList("""
				SELECT b.id, b.amount, b.note, b.status, b.created_at, b.updated_at,
				       j.id AS job_id, j.title, j.trade, j.budget, j.status AS job_status, e.title AS event_title, e.start_date_time,
				       (SELECT COUNT(*) FROM service_bids x WHERE x.job_id = j.id AND x.status IN ('submitted','awarded')) AS bid_count
				FROM service_bids b JOIN service_jobs j ON j.id = b.job_id LEFT JOIN events e ON e.id = j.event_id
				WHERE b.vendor_id = :v ORDER BY b.created_at DESC LIMIT 200
				""", p("v", v.get("id")));
		return Map.of("bids", rows.stream().map(r -> {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("id", r.get("id"));
			m.put("amount", r.get("amount"));
			m.put("note", r.get("note") == null ? "" : r.get("note"));
			m.put("status", r.get("status"));
			m.put("jobId", r.get("job_id"));
			m.put("title", r.get("title"));
			m.put("trade", r.get("trade"));
			m.put("budget", r.get("budget"));
			m.put("jobStatus", r.get("job_status"));
			m.put("eventTitle", r.get("event_title"));
			m.put("eventStart", r.get("start_date_time"));
			m.put("bidCount", ((Number) r.get("bid_count")).intValue());
			m.put("editable", "submitted".equals(r.get("status")) && "open".equals(r.get("job_status")));
			return m;
		}).toList());
	}

	private Map<String, Object> myBid(UUID bidId, Object vendorId) {
		var r = db.queryForList("SELECT b.*, j.status AS job_status FROM service_bids b JOIN service_jobs j ON j.id = b.job_id "
				+ "WHERE b.id = :id AND b.vendor_id = :v", new MapSqlParameterSource("id", bidId).addValue("v", vendorId));
		if (r.isEmpty()) throw ApiException.notFound("Bid not found");
		return r.get(0);
	}

	@Transactional
	public Map<String, Object> updateBid(UUID bidId, Map<String, Object> body) {
		Map<String, Object> v = myVendor(me());
		Map<String, Object> b = myBid(bidId, v.get("id"));
		VendorRules.editable((String) b.get("status"), (String) b.get("job_status"));
		BigDecimal amount = VendorRules.amount(body.get("amount"), "Your quote");
		String note = VendorRules.text(body.get("note"), 500);
		db.update("UPDATE service_bids SET amount = :a, note = :n, updated_at = NOW() WHERE id = :id",
				new MapSqlParameterSource("id", bidId).addValue("a", amount).addValue("n", note == null ? "" : note));
		return Map.of("id", bidId, "status", "submitted", "amount", amount);
	}

	@Transactional
	public Map<String, Object> withdrawBid(UUID bidId) {
		Map<String, Object> v = myVendor(me());
		Map<String, Object> b = myBid(bidId, v.get("id"));
		VendorRules.editable((String) b.get("status"), (String) b.get("job_status"));
		db.update("UPDATE service_bids SET status = 'withdrawn', updated_at = NOW() WHERE id = :id", p("id", bidId));
		return Map.of("id", bidId, "status", "withdrawn");
	}

	// ---------- Awarded work and payments ----------

	public Map<String, Object> work() {
		Map<String, Object> v = myVendor(me());
		var rows = db.queryForList("""
				SELECT j.id, j.title, j.trade, j.status, j.escrow_amount, b.amount, e.title AS event_title, e.start_date_time,
				       e.venue_name, e.city, o.business_name AS organiser, u.phone AS organiser_phone
				FROM service_bids b JOIN service_jobs j ON j.awarded_bid_id = b.id
				JOIN organizers o ON o.id = j.organizer_id JOIN users u ON u.id = o.user_id
				LEFT JOIN events e ON e.id = j.event_id
				WHERE b.vendor_id = :v AND b.status = 'awarded' ORDER BY j.created_at DESC
				""", p("v", v.get("id")));
		return Map.of("jobs", rows.stream().map(r -> {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("id", r.get("id"));
			m.put("title", r.get("title"));
			m.put("trade", r.get("trade"));
			m.put("status", r.get("status"));
			m.put("amount", r.get("amount"));
			m.put("escrowAmount", r.get("escrow_amount"));
			m.put("eventTitle", r.get("event_title"));
			m.put("eventStart", r.get("start_date_time"));
			m.put("venue", r.get("venue_name"));
			m.put("city", r.get("city"));
			m.put("organiser", r.get("organiser"));
			m.put("organiserPhone", r.get("organiser_phone"));
			m.put("milestones", milestones((UUID) r.get("id")));
			return m;
		}).toList());
	}

	private List<Map<String, Object>> milestones(UUID jobId) {
		return db.queryForList("SELECT id, title, amount, status, released_at FROM service_milestones WHERE job_id = :j ORDER BY created_at",
				p("j", jobId)).stream().map(m -> {
					Map<String, Object> x = new LinkedHashMap<>();
					x.put("id", m.get("id"));
					x.put("title", m.get("title"));
					x.put("amount", m.get("amount"));
					x.put("status", m.get("status"));
					x.put("releasedAt", m.get("released_at"));
					return x;
				}).toList();
	}

	// ---------- Brief detail: what each viewer may see ----------

	private Map<String, Object> job(UUID jobId) {
		var r = db.queryForList("SELECT j.*, o.user_id AS organiser_user, o.business_name AS organiser FROM service_jobs j "
				+ "JOIN organizers o ON o.id = j.organizer_id WHERE j.id = :j", p("j", jobId));
		if (r.isEmpty()) throw ApiException.notFound("Brief not found");
		return r.get(0);
	}

	private java.util.Optional<za.vula.api.domain.User> organiserUser(Map<String, Object> job) {
		return users.findById((UUID) job.get("organiser_user"));
	}

	/**
	 * Public: the brief and a bid count. Owner organiser (or admin): every bid and the milestones. A vendor: their own
	 * bid, plus milestones once awarded.
	 */
	public Map<String, Object> jobDetail(UUID jobId) {
		Map<String, Object> j = job(jobId);
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", j.get("id"));
		m.put("title", j.get("title"));
		m.put("trade", j.get("trade"));
		m.put("tradeLabel", VendorRules.TRADES.getOrDefault((String) j.get("trade"), (String) j.get("trade")));
		m.put("budget", j.get("budget"));
		m.put("description", j.get("description") == null ? "" : j.get("description"));
		m.put("status", j.get("status"));
		m.put("organiser", j.get("organiser"));
		m.put("eventId", j.get("event_id"));
		Integer count = db.queryForObject("SELECT COUNT(*) FROM service_bids WHERE job_id = :j AND status IN ('submitted','awarded')", p("j", jobId), Integer.class);
		m.put("bidCount", count == null ? 0 : count);
		m.put("viewer", "public");
		var au = AuthUser.optional();
		if (au.isEmpty()) return m;
		UUID uid = au.get().id();
		boolean owner = uid.equals(j.get("organiser_user"));
		if (owner || AccessPolicy.isAdmin(au.get().role())) {
			m.put("viewer", owner ? "owner" : "admin");
			m.put("escrowAmount", j.get("escrow_amount"));
			m.put("bids", db.queryForList("""
					SELECT b.id, b.amount, b.note, b.status, v.business_name AS vendor, v.verified, v.area, v.city
					FROM service_bids b JOIN service_vendors v ON v.id = b.vendor_id
					WHERE b.job_id = :j AND b.status <> 'withdrawn' ORDER BY b.amount
					""", p("j", jobId)));
			m.put("milestones", milestones(jobId));
			return m;
		}
		var mine = db.queryForList("SELECT b.id, b.amount, b.note, b.status FROM service_bids b JOIN service_vendors v ON v.id = b.vendor_id "
				+ "WHERE b.job_id = :j AND v.user_id = :u AND b.status IN ('submitted','awarded')", new MapSqlParameterSource("j", jobId).addValue("u", uid));
		if (!mine.isEmpty()) {
			m.put("viewer", "vendor");
			m.put("myBid", mine.get(0));
			if ("awarded".equals(mine.get(0).get("status"))) m.put("milestones", milestones(jobId));
		}
		return m;
	}

	// ---------- Organiser: my briefs ----------

	public Map<String, Object> organiserBriefs() {
		UUID uid = me();
		var rows = db.queryForList("""
				SELECT j.id, j.title, j.trade, j.budget, j.description, j.status, j.created_at, e.title AS event_title, e.start_date_time, e.city,
				       o.business_name AS organiser,
				       (SELECT COUNT(*) FROM service_bids b WHERE b.job_id = j.id AND b.status IN ('submitted','awarded')) AS bid_count,
				       (SELECT MIN(b.amount) FROM service_bids b WHERE b.job_id = j.id AND b.status = 'submitted') AS lowest,
				       NULL AS my_bid_id, NULL AS my_amount, NULL AS my_status
				FROM service_jobs j JOIN organizers o ON o.id = j.organizer_id LEFT JOIN events e ON e.id = j.event_id
				WHERE o.user_id = :u ORDER BY j.created_at DESC
				""", p("u", uid));
		return Map.of("jobs", rows.stream().map(r -> {
			Map<String, Object> m = briefView(r);
			m.put("lowestQuote", r.get("lowest"));
			return m;
		}).toList());
	}

	static OffsetDateTime now() {
		return OffsetDateTime.now();
	}
}

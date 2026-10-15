package za.vula.api.crew;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.common.CrewProfileRules;
import za.vula.api.common.CrewRules;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;
import za.vula.api.service.CrewService;
import za.vula.api.service.NotifyService;
import za.vula.api.repo.UserRepo;

/**
 * Crew profiles, portfolios, distance search and hire requests.
 * Privacy: organisers see an approximate area and a rounded distance, never coordinates. Phone numbers are exchanged
 * only once a hire request is accepted. Only people a super admin granted the crew role appear in search.
 */
@Service
public class CrewDirectoryService {
	private final NamedParameterJdbcTemplate db;
	private final CrewService crew;
	private final UserRepo users;
	private final NotifyService notify;

	public CrewDirectoryService(NamedParameterJdbcTemplate db, CrewService crew, UserRepo users, NotifyService notify) {
		this.db = db;
		this.crew = crew;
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

	private Map<String, Object> myCrewRow(UUID userId) {
		List<Map<String, Object>> r = db.queryForList("SELECT * FROM crew_members WHERE user_id = :u", p("u", userId));
		if (r.isEmpty()) throw ApiException.notFound("You are not on the Azantix crew list yet");
		return r.get(0);
	}

	private Map<String, Object> organiserRow(UUID userId) {
		List<Map<String, Object>> r = db.queryForList("SELECT o.id, o.status, o.business_name, u.role FROM organizers o JOIN users u ON u.id = o.user_id "
				+ "WHERE o.user_id = :u", p("u", userId));
		if (r.isEmpty()) throw ApiException.forbidden("Organiser only");
		Map<String, Object> o = r.get(0);
		if (!"approved".equals(o.get("status")) && !AccessPolicy.isAdmin((String) o.get("role"))) {
			throw ApiException.forbidden("Your organiser account is " + o.get("status").toString().replace('_', ' '));
		}
		return o;
	}

	// ---------- Profile (crew) ----------

	public Map<String, Object> myProfile() {
		Map<String, Object> c = myCrewRow(me());
		return profileView(c, true, null);
	}

	@Transactional
	public Map<String, Object> saveProfile(Map<String, Object> body) {
		UUID userId = me();
		Map<String, Object> c = myCrewRow(userId);
		List<String> roles = body.containsKey("roles") ? CrewRules.rolesOf(body.get("roles")) : CrewRules.splitRoles((String) c.get("roles"));
		String kind = CrewProfileRules.kind(body.getOrDefault("kind", c.get("kind")));
		String company = CrewProfileRules.text(body.get("companyName"), 160, "Company name");
		if ("company".equals(kind) && company == null) throw ApiException.bad("Add the company name");
		Integer team = null;
		if (body.get("teamSize") != null && !body.get("teamSize").toString().isBlank()) {
			team = Integer.parseInt(body.get("teamSize").toString().trim());
			if (team < 1 || team > 500) throw ApiException.bad("Team size must be 1 to 500");
		}
		String psira = CrewProfileRules.psira(body.get("psiraNumber"), roles.contains("security"));
		BigDecimal lat = CrewProfileRules.coarse(body.get("lat"), -35, -22, "Latitude");
		BigDecimal lng = CrewProfileRules.coarse(body.get("lng"), 16, 33, "Longitude");
		if ((lat == null) != (lng == null)) throw ApiException.bad("Pick your base area on the map");
		db.update("UPDATE crew_members SET roles = :roles, kind = :kind, company_name = :company, team_size = :team, headline = :headline, "
				+ "area = :area, city = COALESCE(:city, city), base_lat = COALESCE(:lat, base_lat), base_lng = COALESCE(:lng, base_lng), "
				+ "travel_km = :travel, psira_number = :psira, years_experience = :years, bio = :bio, day_rate = :rate WHERE id = :id",
				new MapSqlParameterSource().addValue("roles", CrewRules.joinRoles(roles)).addValue("kind", kind)
						.addValue("company", "company".equals(kind) ? company : null).addValue("team", team)
						.addValue("headline", CrewProfileRules.text(body.get("headline"), 140, "Headline"))
						.addValue("area", CrewProfileRules.text(body.get("area"), 100, "Area"))
						.addValue("city", CrewProfileRules.text(body.get("city"), 100, "City"))
						.addValue("lat", lat).addValue("lng", lng).addValue("travel", CrewProfileRules.travelKm(body.get("travelKm")))
						.addValue("psira", psira)
						.addValue("years", body.get("yearsExperience") == null || body.get("yearsExperience").toString().isBlank() ? null
								: Math.max(0, Math.min(60, Integer.parseInt(body.get("yearsExperience").toString().trim()))))
						.addValue("bio", CrewRules.bio(body.getOrDefault("bio", c.get("bio"))))
						.addValue("rate", CrewRules.optionalRate(body.getOrDefault("dayRate", c.get("day_rate"))))
						.addValue("id", c.get("id")));
		return myProfile();
	}

	@Transactional
	public Map<String, Object> addPortfolio(Map<String, Object> body) {
		Map<String, Object> c = myCrewRow(me());
		Long n = db.queryForObject("SELECT COUNT(*) FROM crew_portfolio WHERE crew_id = :c", p("c", c.get("id")), Long.class);
		if (n != null && n >= CrewProfileRules.MAX_PORTFOLIO) throw ApiException.bad("Portfolios hold up to " + CrewProfileRules.MAX_PORTFOLIO + " items");
		db.update("INSERT INTO crew_portfolio (crew_id, kind, url, caption) VALUES (:c, :k, :u, :cap)",
				new MapSqlParameterSource().addValue("c", c.get("id")).addValue("k", CrewProfileRules.portfolioKind(body.get("kind")))
						.addValue("u", CrewProfileRules.portfolioUrl(body.get("url")))
						.addValue("cap", CrewProfileRules.text(body.get("caption"), 160, "Caption")));
		return myProfile();
	}

	@Transactional
	public Map<String, Object> removePortfolio(UUID itemId) {
		Map<String, Object> c = myCrewRow(me());
		int n = db.update("DELETE FROM crew_portfolio WHERE id = :i AND crew_id = :c", new MapSqlParameterSource().addValue("i", itemId).addValue("c", c.get("id")));
		if (n == 0) throw ApiException.notFound("Portfolio item not found");
		return myProfile();
	}

	private Map<String, Object> profileView(Map<String, Object> c, boolean own, Integer distanceKm) {
		Map<String, Object> v = new LinkedHashMap<>();
		v.put("id", c.get("id"));
		String kind = c.get("kind") == null ? "individual" : (String) c.get("kind");
		v.put("kind", kind);
		String person = db.queryForObject("SELECT COALESCE(first_name, 'Azantix crew') || COALESCE(' ' || LEFT(last_name, 1) || '.', '') FROM users WHERE id = :u",
				p("u", c.get("user_id")), String.class);
		v.put("name", "company".equals(kind) && c.get("company_name") != null ? c.get("company_name") : person);
		v.put("contactName", person);
		v.put("companyName", c.get("company_name"));
		v.put("teamSize", c.get("team_size"));
		v.put("headline", c.get("headline"));
		v.put("roles", CrewRules.splitRoles((String) c.get("roles")));
		v.put("area", c.get("area") != null ? c.get("area") : c.get("city"));
		v.put("city", c.get("city"));
		v.put("travelKm", c.get("travel_km"));
		v.put("yearsExperience", c.get("years_experience"));
		v.put("bio", c.get("bio"));
		v.put("dayRate", c.get("day_rate"));
		v.put("psiraRegistered", c.get("psira_number") != null);
		if (own) {
			v.put("psiraNumber", c.get("psira_number"));
			v.put("hasBase", c.get("base_lat") != null);
		}
		if (distanceKm != null) v.put("distanceKm", distanceKm);
		v.put("portfolio", db.queryForList("SELECT id, kind, url, caption FROM crew_portfolio WHERE crew_id = :c ORDER BY created_at", p("c", c.get("id"))));
		v.put("bookedShifts", db.queryForObject("SELECT COUNT(*) FROM crew_bookings WHERE crew_id = :c AND status IN ('booked','checked_in','done')",
				p("c", c.get("id")), Long.class));
		return v;
	}

	// ---------- Search (organiser) ----------

	public Map<String, Object> search(UUID eventId, String role, Integer maxKm) {
		UUID userId = me();
		Map<String, Object> org = organiserRow(userId);
		Map<String, Object> ev = ownedEvent(org, eventId, userId);
		String wanted = role == null || role.isBlank() ? null : CrewRules.role(role);
		int limit = maxKm == null ? 50 : Math.max(1, Math.min(500, maxKm));
		BigDecimal elat = (BigDecimal) ev.get("lat"), elng = (BigDecimal) ev.get("lng");
		List<Map<String, Object>> out = new ArrayList<>();
		int outOfRange = 0;
		for (Map<String, Object> c : db.queryForList("SELECT m.* FROM crew_members m JOIN users u ON u.id = m.user_id WHERE m.status = 'active' "
				+ "AND u.is_active AND (',' || u.roles || ',') LIKE '%,crew,%'", Map.of())) {
			List<String> skills = CrewRules.splitRoles((String) c.get("roles"));
			if (wanted != null && !skills.contains(wanted)) continue;
			Integer dist = null;
			if (elat != null && elng != null && c.get("base_lat") != null) {
				double km = CrewProfileRules.km(elat.doubleValue(), elng.doubleValue(), ((BigDecimal) c.get("base_lat")).doubleValue(),
						((BigDecimal) c.get("base_lng")).doubleValue());
				int travel = c.get("travel_km") == null ? 40 : ((Number) c.get("travel_km")).intValue();
				if (km > limit || km > travel) {
					outOfRange++;
					continue;
				}
				dist = CrewProfileRules.shownKm(km);
			} else if (elat != null) {
				outOfRange++;
				continue;
			}
			Map<String, Object> v = profileView(c, false, dist);
			v.remove("bio");
			out.add(v);
		}
		out.sort(Comparator.comparing((Map<String, Object> m) -> m.get("distanceKm") == null ? Integer.MAX_VALUE : (Integer) m.get("distanceKm")));
		Map<String, Object> res = new LinkedHashMap<>();
		res.put("event", Map.of("id", ev.get("id"), "title", ev.get("title"), "hasLocation", elat != null));
		res.put("crew", out);
		res.put("outOfRange", outOfRange);
		res.put("skills", CrewRules.ROLES);
		return res;
	}

	public Map<String, Object> publicProfile(UUID crewId) {
		organiserRow(me());
		List<Map<String, Object>> r = db.queryForList("SELECT * FROM crew_members WHERE id = :id AND status = 'active'", p("id", crewId));
		if (r.isEmpty()) throw ApiException.notFound("Crew member not found");
		return profileView(r.get(0), false, null);
	}

	private Map<String, Object> ownedEvent(Map<String, Object> org, UUID eventId, UUID userId) {
		List<Map<String, Object>> r = db.queryForList("SELECT id, title, lat, lng, organizer_id, start_date_time FROM events WHERE id = :e", p("e", eventId));
		if (r.isEmpty()) throw ApiException.notFound("Event not found");
		Map<String, Object> ev = r.get(0);
		if (!ev.get("organizer_id").equals(org.get("id")) && !AccessPolicy.isAdmin((String) org.get("role"))) {
			throw ApiException.forbidden("You do not own this event");
		}
		return ev;
	}

	// ---------- Hire requests ----------

	@Transactional
	public Map<String, Object> request(UUID eventId, Map<String, Object> body) {
		UUID userId = me();
		Map<String, Object> org = organiserRow(userId);
		Map<String, Object> ev = ownedEvent(org, eventId, userId);
		UUID crewId;
		try {
			crewId = UUID.fromString(String.valueOf(body.get("crewId")));
		} catch (IllegalArgumentException e) {
			throw ApiException.bad("Pick a crew member");
		}
		List<Map<String, Object>> cr = db.queryForList("SELECT m.*, u.roles AS account_roles FROM crew_members m JOIN users u ON u.id = m.user_id "
				+ "WHERE m.id = :c AND m.status = 'active'", p("c", crewId));
		if (cr.isEmpty()) throw ApiException.notFound("Crew member not found");
		Map<String, Object> c = cr.get(0);
		if (!("," + c.get("account_roles") + ",").contains(",crew,")) throw ApiException.bad("This person isn't approved as crew yet");
		String role = CrewRules.role(String.valueOf(body.get("role")));
		CrewRules.holdsRole(CrewRules.splitRoles((String) c.get("roles")), role);
		String shift = CrewRules.shift(String.valueOf(body.get("shift")));
		BigDecimal rate = CrewRules.requiredRate(body.get("rate"));
		Long booked = db.queryForObject("SELECT COUNT(*) FROM crew_bookings WHERE event_id = :e AND crew_id = :c AND role = :r AND shift = :s AND status = 'booked'",
				new MapSqlParameterSource().addValue("e", eventId).addValue("c", crewId).addValue("r", role).addValue("s", shift), Long.class);
		if (booked != null && booked > 0) throw ApiException.conflict("This person is already booked for that role and shift");
		Integer dist = null;
		if (ev.get("lat") != null && c.get("base_lat") != null) {
			dist = CrewProfileRules.shownKm(CrewProfileRules.km(((BigDecimal) ev.get("lat")).doubleValue(), ((BigDecimal) ev.get("lng")).doubleValue(),
					((BigDecimal) c.get("base_lat")).doubleValue(), ((BigDecimal) c.get("base_lng")).doubleValue()));
		}
		UUID id;
		try {
			id = db.queryForObject("INSERT INTO crew_hire_requests (organizer_id, event_id, crew_id, role, shift, rate, message, distance_km) "
					+ "VALUES (:o, :e, :c, :r, :s, :rate, :m, :d) RETURNING id", new MapSqlParameterSource().addValue("o", org.get("id"))
							.addValue("e", eventId).addValue("c", crewId).addValue("r", role).addValue("s", shift).addValue("rate", rate)
							.addValue("m", CrewRules.note(body.get("message"))).addValue("d", dist), UUID.class);
		} catch (org.springframework.dao.DuplicateKeyException e) {
			throw ApiException.conflict("You already asked this person for that role and shift");
		}
		users.findById((UUID) c.get("user_id")).ifPresent(u -> notify.whatsapp(u, "crew_hire_request",
				org.get("business_name") + " wants to book you as " + CrewRules.label(role) + " for " + ev.get("title")
						+ " at R" + rate.toPlainString() + ". Open Azantix to accept or decline."));
		return requestView(id, "organiser");
	}

	public List<Map<String, Object>> organiserRequests() {
		Map<String, Object> org = organiserRow(me());
		return db.queryForList("SELECT id FROM crew_hire_requests WHERE organizer_id = :o ORDER BY created_at DESC LIMIT 200", p("o", org.get("id")))
				.stream().map(r -> requestView((UUID) r.get("id"), "organiser")).toList();
	}

	public List<Map<String, Object>> crewRequests() {
		Map<String, Object> c = myCrewRow(me());
		return db.queryForList("SELECT id FROM crew_hire_requests WHERE crew_id = :c ORDER BY created_at DESC LIMIT 200", p("c", c.get("id")))
				.stream().map(r -> requestView((UUID) r.get("id"), "crew")).toList();
	}

	@Transactional
	public Map<String, Object> decide(UUID requestId, boolean accept, String reason) {
		Map<String, Object> c = myCrewRow(me());
		List<Map<String, Object>> r = db.queryForList("SELECT * FROM crew_hire_requests WHERE id = :id AND crew_id = :c FOR UPDATE",
				new MapSqlParameterSource().addValue("id", requestId).addValue("c", c.get("id")));
		if (r.isEmpty()) throw ApiException.notFound("Request not found");
		Map<String, Object> req = r.get(0);
		if (!"pending".equals(req.get("status"))) throw ApiException.bad("This request was already " + req.get("status"));
		UUID booking = null;
		if (accept) {
			booking = crew.bookAcceptedRequest((UUID) req.get("organizer_id"), (UUID) req.get("event_id"), (UUID) c.get("id"),
					(String) req.get("role"), (String) req.get("shift"), (BigDecimal) req.get("rate"));
		}
		db.update("UPDATE crew_hire_requests SET status = :s, booking_id = :b, decline_reason = :r, decided_at = NOW() WHERE id = :id",
				new MapSqlParameterSource().addValue("s", accept ? "accepted" : "declined").addValue("b", booking)
						.addValue("r", accept ? null : CrewRules.note(reason)).addValue("id", requestId));
		return requestView(requestId, "crew");
	}

	@Transactional
	public Map<String, Object> cancel(UUID requestId) {
		Map<String, Object> org = organiserRow(me());
		int n = db.update("UPDATE crew_hire_requests SET status = 'cancelled', decided_at = NOW() WHERE id = :id AND organizer_id = :o AND status = 'pending'",
				new MapSqlParameterSource().addValue("id", requestId).addValue("o", org.get("id")));
		if (n == 0) throw ApiException.bad("Only a pending request can be cancelled");
		return requestView(requestId, "organiser");
	}

	/** Phone numbers appear for both sides only once the request is accepted. */
	Map<String, Object> requestView(UUID id, String viewer) {
		Map<String, Object> r = db.queryForMap("SELECT h.*, e.title AS event_title, e.start_date_time, e.venue_name, o.business_name, "
				+ "ou.phone AS organiser_phone, cu.phone AS crew_phone, m.kind, m.company_name, m.area, m.city, "
				+ "COALESCE(cu.first_name, 'Azantix crew') || COALESCE(' ' || LEFT(cu.last_name, 1) || '.', '') AS crew_person "
				+ "FROM crew_hire_requests h JOIN events e ON e.id = h.event_id JOIN organizers o ON o.id = h.organizer_id "
				+ "JOIN users ou ON ou.id = o.user_id JOIN crew_members m ON m.id = h.crew_id JOIN users cu ON cu.id = m.user_id WHERE h.id = :id", p("id", id));
		Map<String, Object> v = new LinkedHashMap<>();
		v.put("id", r.get("id"));
		v.put("status", r.get("status"));
		v.put("role", r.get("role"));
		v.put("shift", r.get("shift"));
		v.put("rate", r.get("rate"));
		v.put("message", r.get("message"));
		v.put("distanceKm", r.get("distance_km"));
		v.put("eventId", r.get("event_id"));
		v.put("eventTitle", r.get("event_title"));
		v.put("eventStart", r.get("start_date_time"));
		v.put("venue", r.get("venue_name"));
		v.put("organiser", r.get("business_name"));
		v.put("crewId", r.get("crew_id"));
		v.put("crewName", "company".equals(r.get("kind")) && r.get("company_name") != null ? r.get("company_name") : r.get("crew_person"));
		v.put("crewArea", r.get("area") != null ? r.get("area") : r.get("city"));
		v.put("declineReason", r.get("decline_reason"));
		v.put("bookingId", r.get("booking_id"));
		v.put("createdAt", r.get("created_at"));
		boolean accepted = "accepted".equals(r.get("status"));
		v.put("contactPhone", accepted ? ("organiser".equals(viewer) ? r.get("crew_phone") : r.get("organiser_phone")) : null);
		return v;
	}

	public static List<Map<String, String>> skills() {
		return CrewRules.ROLES.stream().map(r -> Map.of("id", r, "label", CrewRules.label(r),
				"portfolio", String.valueOf(CrewRules.PORTFOLIO_SKILLS.contains(r)))).toList();
	}
}

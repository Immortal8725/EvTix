package za.vula.api.follow;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.common.GeoRadius;
import za.vula.api.domain.Event;
import za.vula.api.domain.User;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.AccessPolicy;
import za.vula.api.service.NotifyService;

/**
 * Follow organisers, artists and venues and hear about their events. This is not a social network:
 * fans follow and get alerts; only profile owners post (to their own wall); there are no comments or messages.
 */
@Service
public class FollowService {
	private static final Logger log = LoggerFactory.getLogger(FollowService.class);
	private final NamedParameterJdbcTemplate db;
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	private za.vula.api.ratings.EventRatingService ratings;
	private final UserRepo users;
	private final NotifyService notify;

	public FollowService(NamedParameterJdbcTemplate db, UserRepo users, NotifyService notify) {
		this.db = db;
		this.users = users;
		this.notify = notify;
	}

	static MapSqlParameterSource p() {
		return new MapSqlParameterSource();
	}

	// ---------------------------------------------------------------- profiles

	/** A public profile: name, photo, bio, follower count, upcoming events. Organisers must be approved. */
	public Map<String, Object> resolve(String kind, String slug) {
		String k = FollowRules.kind(kind);
		String sql = switch (k) {
			case "organiser" -> "SELECT id, business_name AS name, slug, NULL AS photo_url, NULL AS bio, NULL AS genres, NULL AS socials,"
					+ " is_verified AS verified, NULL AS city, user_id AS owner_user_id FROM organizers WHERE slug = :s AND lower(status) = 'approved'";
			case "venue" -> "SELECT v.id, v.name, v.slug, v.photo_url, coalesce(v.bio, v.tagline) AS bio, NULL AS genres, NULL AS socials,"
					+ " true AS verified, v.city, o.user_id AS owner_user_id FROM venues v LEFT JOIN organizers o ON o.id = v.organizer_id WHERE v.slug = :s";
			default -> "SELECT id, name, slug, photo_url, bio, genres, socials, verified, NULL AS city,"
					+ " CASE WHEN verified THEN owner_user_id ELSE created_by END AS owner_user_id FROM artists WHERE slug = :s";
		};
		List<Map<String, Object>> rows = db.queryForList(sql, p().addValue("s", slug));
		if (rows.isEmpty()) throw ApiException.notFound("Profile not found");
		Map<String, Object> r = new LinkedHashMap<>(rows.get(0));
		r.put("kind", k);
		return r;
	}

	public Map<String, Object> resolveById(String kind, UUID id) {
		String k = FollowRules.kind(kind);
		String table = switch (k) { case "organiser" -> "organizers"; case "venue" -> "venues"; default -> "artists"; };
		List<String> slugs = db.queryForList("SELECT slug FROM " + table + " WHERE id = :id", p().addValue("id", id), String.class);
		if (slugs.isEmpty()) throw ApiException.notFound("Profile not found");
		String slug = slugs.get(0);
		if (slug == null && "organiser".equals(k)) {
			// Older organisers get their public slug on first use (same shape as the /o/{slug} link).
			String name = db.queryForObject("SELECT business_name FROM organizers WHERE id = :id", p().addValue("id", id), String.class);
			String base = FollowRules.slug(name == null ? "organiser" : name);
			slug = ("artist".equals(base) ? "organiser" : base) + "-" + id.toString().substring(0, 8);
			db.update("UPDATE organizers SET slug = :s WHERE id = :id AND slug IS NULL", p().addValue("s", slug).addValue("id", id));
		}
		if (slug == null) throw ApiException.notFound("Profile not found");
		return resolve(k, slug);
	}

	public Map<String, Object> publicProfile(String kind, String slug, User viewer) {
		Map<String, Object> r = resolve(kind, slug);
		String k = (String) r.get("kind");
		UUID id = (UUID) r.get("id");
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("kind", k);
		out.put("id", id);
		out.put("slug", r.get("slug"));
		out.put("name", r.get("name"));
		out.put("photoUrl", r.get("photo_url"));
		out.put("bio", r.get("bio"));
		out.put("city", r.get("city"));
		out.put("verified", Boolean.TRUE.equals(r.get("verified")));
		String genres = (String) r.get("genres");
		out.put("genres", genres == null ? List.of() : List.of(genres.split(",")));
		out.put("socials", ProfileRules.decodeSocials((String) r.get("socials")));
		out.put("followerCount", followerCount(k, id));
		out.put("events", upcoming(k, id, (String) r.get("slug")));
		out.put("url", "/" + k + "/" + r.get("slug"));
		if (ratings != null && "organiser".equals(k)) {
			var summary = ratings.organiserSummaries(List.of(id))
					.getOrDefault(id, za.vula.api.ratings.EventRatingService.Summary.NONE);
			out.put("organiserAverageRating", summary.average());
			out.put("organiserRatingCount", summary.count());
		}
		if (viewer != null) {
			out.put("following", isFollowing(viewer.getId(), k, id));
			out.put("canPost", canManage(viewer, r));
		}
		return out;
	}

	public long followerCount(String kind, UUID id) {
		Long n = "organiser".equals(kind)
				? db.queryForObject("SELECT count(*) FROM organizer_follows WHERE organizer_id = :id", p().addValue("id", id), Long.class)
				: db.queryForObject("SELECT count(*) FROM profile_follows WHERE kind = :k AND profile_id = :id",
						p().addValue("k", kind).addValue("id", id), Long.class);
		return n == null ? 0 : n;
	}

	boolean isFollowing(UUID userId, String kind, UUID id) {
		Long n = "organiser".equals(kind)
				? db.queryForObject("SELECT count(*) FROM organizer_follows WHERE organizer_id = :id AND user_id = :u",
						p().addValue("id", id).addValue("u", userId), Long.class)
				: db.queryForObject("SELECT count(*) FROM profile_follows WHERE kind = :k AND profile_id = :id AND user_id = :u",
						p().addValue("k", kind).addValue("id", id).addValue("u", userId), Long.class);
		return n != null && n > 0;
	}

	private static final String EVENT_COLS = "e.id, e.slug, e.title, e.city, e.venue_name, e.start_date_time, e.banner_image_url, e.lat, e.lng";

	List<Map<String, Object>> upcoming(String kind, UUID id, String slug) {
		String where = switch (kind) {
			case "organiser" -> "e.organizer_id = :id";
			case "venue" -> "e.venue_slug = :slug";
			default -> "e.id IN (SELECT event_id FROM event_artists WHERE artist_id = :id)";
		};
		return events("SELECT " + EVENT_COLS + " FROM events e WHERE " + where
				+ " AND e.status = 'published' AND e.start_date_time > now() AND coalesce(e.student_gated, false) = false"
				+ " ORDER BY e.start_date_time LIMIT 50", p().addValue("id", id).addValue("slug", slug));
	}

	private List<Map<String, Object>> events(String sql, MapSqlParameterSource params) {
		List<Map<String, Object>> out = new ArrayList<>();
		for (Map<String, Object> e : db.queryForList(sql, params)) {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("id", e.get("id"));
			m.put("slug", e.get("slug"));
			m.put("title", e.get("title"));
			m.put("city", e.get("city") == null ? "" : e.get("city"));
			m.put("venueName", e.get("venue_name") == null ? "" : e.get("venue_name"));
			m.put("startDateTime", iso(e.get("start_date_time")));
			m.put("bannerImageUrl", e.get("banner_image_url"));
			out.add(m);
		}
		return out;
	}

	static String iso(Object ts) {
		if (ts instanceof Timestamp t) return t.toInstant().atOffset(ZoneOffset.UTC).toString();
		if (ts instanceof OffsetDateTime o) return o.toString();
		return ts == null ? null : ts.toString();
	}

	/** Owner of the profile (organiser account, venue's organiser, or the verified artist) or a super admin. */
	public boolean canManage(User user, Map<String, Object> profile) {
		if (user == null) return false;
		if (AccessPolicy.isSuperAdmin(user.getRole())) return true;
		Object owner = profile.get("owner_user_id");
		return owner != null && owner.equals(user.getId());
	}

	public void requireManage(User user, Map<String, Object> profile) {
		if (!canManage(user, profile)) throw ApiException.forbidden("Only the profile owner can do that");
	}

	// ---------------------------------------------------------------- follow

	@Transactional
	public Map<String, Object> follow(User user, String kind, UUID id, boolean want) {
		Map<String, Object> prof = resolveById(kind, id);
		String k = (String) prof.get("kind");
		MapSqlParameterSource ps = p().addValue("u", user.getId()).addValue("k", k).addValue("id", id);
		if ("organiser".equals(k)) {
			if (want) db.update("INSERT INTO organizer_follows(user_id, organizer_id) VALUES (:u, :id) ON CONFLICT DO NOTHING", ps);
			else db.update("DELETE FROM organizer_follows WHERE user_id = :u AND organizer_id = :id", ps);
		} else {
			if (want) db.update("INSERT INTO profile_follows(user_id, kind, profile_id) VALUES (:u, :k, :id) ON CONFLICT DO NOTHING", ps);
			else db.update("DELETE FROM profile_follows WHERE user_id = :u AND kind = :k AND profile_id = :id", ps);
		}
		if (!want) db.update("DELETE FROM follow_settings WHERE user_id = :u AND kind = :k AND profile_id = :id", ps);
		return Map.of("following", want, "followerCount", followerCount(k, id));
	}

	public Map<String, Object> settings(User user, String kind, UUID id) {
		String k = FollowRules.kind(kind);
		List<Map<String, Object>> rows = db.queryForList("SELECT * FROM follow_settings WHERE user_id = :u AND kind = :k AND profile_id = :id",
				p().addValue("u", user.getId()).addValue("k", k).addValue("id", id));
		Map<String, Object> s = rows.isEmpty() ? null : rows.get(0);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("inapp", s == null || Boolean.TRUE.equals(s.get("inapp")));
		out.put("email", s == null || Boolean.TRUE.equals(s.get("email")));
		out.put("sms", s != null && Boolean.TRUE.equals(s.get("sms")));
		out.put("whatsapp", s != null && Boolean.TRUE.equals(s.get("whatsapp")));
		out.put("nearOnly", s != null && Boolean.TRUE.equals(s.get("near_only")));
		out.put("radiusKm", s == null ? null : s.get("radius_km"));
		out.put("hasPoint", s != null && s.get("lat") != null);
		return out;
	}

	@Transactional
	public Map<String, Object> saveSettings(User user, String kind, UUID id, Map<String, Object> body) {
		String k = FollowRules.kind(kind);
		if (!isFollowing(user.getId(), k, id)) throw ApiException.bad("Follow first, then choose your alerts");
		boolean nearOnly = bool(body, "nearOnly", false);
		Double lat = num(body.get("lat")), lng = num(body.get("lng"));
		Double km = num(body.get("radiusKm"));
		if (nearOnly && !GeoRadius.validPoint(lat, lng)) throw ApiException.bad("Share a location or pick a city to use 'only near me'");
		boolean whatsapp = bool(body, "whatsapp", false);
		if (whatsapp && !user.isWhatsappOptIn()) throw ApiException.bad("Turn on WhatsApp messages in your account first");
		db.update("INSERT INTO follow_settings(user_id, kind, profile_id, inapp, email, sms, whatsapp, near_only, lat, lng, radius_km, updated_at)"
				+ " VALUES (:u, :k, :id, :inapp, :email, :sms, :wa, :near, :lat, :lng, :km, now())"
				+ " ON CONFLICT (user_id, kind, profile_id) DO UPDATE SET inapp = :inapp, email = :email, sms = :sms, whatsapp = :wa,"
				+ " near_only = :near, lat = :lat, lng = :lng, radius_km = :km, updated_at = now()",
				p().addValue("u", user.getId()).addValue("k", k).addValue("id", id)
						.addValue("inapp", bool(body, "inapp", true)).addValue("email", bool(body, "email", true))
						.addValue("sms", bool(body, "sms", false)).addValue("wa", whatsapp).addValue("near", nearOnly)
						// Rounded to ~1 km so we keep an area, not a home address.
						.addValue("lat", nearOnly ? round2(lat) : null).addValue("lng", nearOnly ? round2(lng) : null)
						.addValue("km", nearOnly ? GeoRadius.clampKm(km) : null));
		return settings(user, k, id);
	}

	private static BigDecimal round2(Double d) {
		return d == null ? null : BigDecimal.valueOf(Math.round(d * 100) / 100.0);
	}

	static boolean bool(Map<String, Object> b, String key, boolean dflt) {
		Object v = b == null ? null : b.get(key);
		return v == null ? dflt : Boolean.parseBoolean(String.valueOf(v));
	}

	static Double num(Object v) {
		if (v == null || String.valueOf(v).isBlank()) return null;
		try {
			return Double.parseDouble(String.valueOf(v));
		} catch (NumberFormatException e) {
			throw ApiException.bad("Not a number: " + v);
		}
	}

	/** Profiles this fan follows, and the upcoming events from all of them (Following tab). */
	public Map<String, Object> following(User user) {
		List<Map<String, Object>> profiles = new ArrayList<>();
		MapSqlParameterSource ps = p().addValue("u", user.getId());
		for (Map<String, Object> r : db.queryForList(
				"SELECT 'organiser' AS kind, o.id, o.business_name AS name, o.slug, NULL AS photo_url FROM organizer_follows f"
						+ " JOIN organizers o ON o.id = f.organizer_id WHERE f.user_id = :u"
						+ " UNION ALL SELECT 'artist', a.id, a.name, a.slug, a.photo_url FROM profile_follows f JOIN artists a ON a.id = f.profile_id"
						+ " WHERE f.user_id = :u AND f.kind = 'artist'"
						+ " UNION ALL SELECT 'venue', v.id, v.name, v.slug, v.photo_url FROM profile_follows f JOIN venues v ON v.id = f.profile_id"
						+ " WHERE f.user_id = :u AND f.kind = 'venue' ORDER BY 3", ps)) {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("kind", r.get("kind"));
			m.put("id", r.get("id"));
			m.put("name", r.get("name"));
			m.put("slug", r.get("slug"));
			m.put("photoUrl", r.get("photo_url"));
			profiles.add(m);
		}
		List<Map<String, Object>> evs = events("SELECT " + EVENT_COLS + " FROM events e WHERE e.status = 'published' AND coalesce(e.student_gated, false) = false AND e.start_date_time > now() AND ("
				+ " e.organizer_id IN (SELECT organizer_id FROM organizer_follows WHERE user_id = :u)"
				+ " OR e.id IN (SELECT ea.event_id FROM event_artists ea JOIN profile_follows f ON f.kind = 'artist' AND f.profile_id = ea.artist_id WHERE f.user_id = :u)"
				+ " OR e.venue_slug IN (SELECT v.slug FROM venues v JOIN profile_follows f ON f.kind = 'venue' AND f.profile_id = v.id WHERE f.user_id = :u))"
				+ " ORDER BY e.start_date_time LIMIT 100", ps);
		return Map.of("profiles", profiles, "events", evs);
	}

	/** Every profile kind and slug, for the sitemap. */
	public List<Map<String, Object>> sitemap() {
		return db.queryForList("SELECT 'organiser' AS kind, slug FROM organizers WHERE lower(status) = 'approved' AND slug IS NOT NULL"
				+ " UNION ALL SELECT 'artist', slug FROM artists UNION ALL SELECT 'venue', slug FROM venues ORDER BY 1, 2", p());
	}

	// ---------------------------------------------------------------- presale

	public FollowRules.Presale presale(UUID eventId) {
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT follower_presale_at, public_sale_at FROM event_follow_state WHERE event_id = :e", p().addValue("e", eventId));
		if (rows.isEmpty() || rows.get(0).get("follower_presale_at") == null) return null;
		return new FollowRules.Presale(odt(rows.get(0).get("follower_presale_at")), odt(rows.get(0).get("public_sale_at")));
	}

	static OffsetDateTime odt(Object o) {
		if (o instanceof Timestamp t) return t.toInstant().atOffset(ZoneOffset.UTC);
		if (o instanceof OffsetDateTime d) return d;
		return o == null ? null : OffsetDateTime.parse(o.toString());
	}

	@Transactional
	public Map<String, Object> setPresale(UUID eventId, OffsetDateTime followersAt, OffsetDateTime publicAt) {
		if (followersAt == null && publicAt == null) {
			db.update("UPDATE event_follow_state SET follower_presale_at = NULL, public_sale_at = NULL WHERE event_id = :e", p().addValue("e", eventId));
			return presaleView(eventId);
		}
		FollowRules.validatePresale(new FollowRules.Presale(followersAt, publicAt), OffsetDateTime.now());
		db.update("INSERT INTO event_follow_state(event_id, follower_presale_at, public_sale_at) VALUES (:e, :f, :p)"
				+ " ON CONFLICT (event_id) DO UPDATE SET follower_presale_at = :f, public_sale_at = :p, onsale_sent_at = NULL",
				p().addValue("e", eventId).addValue("f", followersAt).addValue("p", publicAt));
		return presaleView(eventId);
	}

	public Map<String, Object> presaleView(UUID eventId) {
		FollowRules.Presale p = presale(eventId);
		Map<String, Object> m = new HashMap<>();
		m.put("followerPresaleAt", p == null ? null : p.followersAt());
		m.put("publicSaleAt", p == null ? null : p.publicAt());
		m.put("gate", FollowRules.gate(p, OffsetDateTime.now()).name());
		return m;
	}

	/** Does this fan follow the organiser, a tagged artist or the venue of the event? */
	public boolean followsEvent(UUID userId, UUID eventId) {
		Long n = db.queryForObject("SELECT count(*) FROM events e WHERE e.id = :e AND ("
				+ " EXISTS (SELECT 1 FROM organizer_follows f WHERE f.organizer_id = e.organizer_id AND f.user_id = :u)"
				+ " OR EXISTS (SELECT 1 FROM event_artists ea JOIN profile_follows f ON f.kind = 'artist' AND f.profile_id = ea.artist_id"
				+ "   WHERE ea.event_id = e.id AND f.user_id = :u)"
				+ " OR EXISTS (SELECT 1 FROM venues v JOIN profile_follows f ON f.kind = 'venue' AND f.profile_id = v.id"
				+ "   WHERE v.slug = e.venue_slug AND f.user_id = :u))", p().addValue("e", eventId).addValue("u", userId), Long.class);
		return n != null && n > 0;
	}

	/** Server-side presale gate, called from checkout. The organiser's own team and admins are not blocked. */
	public void requireMayBuy(User user, Event event) {
		FollowRules.Presale p = presale(event.getId());
		if (p == null) return;
		if (AccessPolicy.isAdmin(user.getRole())) return;
		FollowRules.Gate g = FollowRules.gate(p, OffsetDateTime.now());
		if (g == FollowRules.Gate.OPEN) return;
		FollowRules.requireMayBuy(p, g == FollowRules.Gate.FOLLOWERS_ONLY && followsEvent(user.getId(), event.getId()), OffsetDateTime.now());
	}

	// ---------------------------------------------------------------- lineup

	@Transactional
	public Map<String, Object> setLineup(Event event, List<?> artistIds, String venueSlug) {
		db.update("DELETE FROM event_artists WHERE event_id = :e", p().addValue("e", event.getId()));
		int i = 0;
		Set<UUID> seen = new LinkedHashSet<>();
		for (Object raw : artistIds == null ? List.of() : artistIds) {
			UUID a = UUID.fromString(String.valueOf(raw));
			if (!seen.add(a)) continue;
			if (seen.size() > 30) throw ApiException.bad("Tag up to 30 artists");
			Long ok = db.queryForObject("SELECT count(*) FROM artists WHERE id = :a", p().addValue("a", a), Long.class);
			if (ok == null || ok == 0) throw ApiException.bad("Unknown artist");
			db.update("INSERT INTO event_artists(event_id, artist_id, sort_order) VALUES (:e, :a, :i)",
					p().addValue("e", event.getId()).addValue("a", a).addValue("i", i++));
		}
		if (venueSlug != null) {
			String vs = venueSlug.isBlank() ? null : venueSlug.trim();
			if (vs != null) {
				Long ok = db.queryForObject("SELECT count(*) FROM venues WHERE slug = :s", p().addValue("s", vs), Long.class);
				if (ok == null || ok == 0) throw ApiException.bad("Unknown venue");
			}
			db.update("UPDATE events SET venue_slug = :s WHERE id = :e", p().addValue("s", vs).addValue("e", event.getId()));
			event.setVenueSlug(vs);
		}
		if ("published".equals(event.getStatus())) {
			// Newly tagged artists' followers hear about it; dedupe stops repeats for everyone else.
			announce(event);
		}
		return lineup(event.getId());
	}

	public Map<String, Object> publicLineup(UUID eventId) {
		Long n = db.queryForObject("SELECT count(*) FROM events WHERE id = :e AND status = 'published'", p().addValue("e", eventId), Long.class);
		if (n == null || n == 0) throw ApiException.notFound("Event not found");
		return lineup(eventId);
	}

	public Map<String, Object> lineup(UUID eventId) {
		List<Map<String, Object>> artists = db.queryForList("SELECT a.id, a.name, a.slug, a.photo_url AS \"photoUrl\", a.verified FROM event_artists ea"
				+ " JOIN artists a ON a.id = ea.artist_id WHERE ea.event_id = :e ORDER BY ea.sort_order", p().addValue("e", eventId));
		List<Map<String, Object>> venue = db.queryForList("SELECT v.id, v.name, v.slug FROM events e JOIN venues v ON v.slug = e.venue_slug WHERE e.id = :e",
				p().addValue("e", eventId));
		Map<String, Object> m = new HashMap<>();
		m.put("artists", artists);
		m.put("venue", venue.isEmpty() ? null : venue.get(0));
		return m;
	}

	// ---------------------------------------------------------------- alerts

	public record Source(String kind, UUID id, String name) {}

	/** Who should hear about an event: followers of its organiser, tagged artists and venue (each fan once). */
	Map<UUID, Source> eventAudience(UUID eventId) {
		Map<UUID, Source> out = new LinkedHashMap<>();
		for (Map<String, Object> r : db.queryForList(
				"SELECT f.user_id, 'organiser' AS kind, o.id, o.business_name AS name, 1 AS rank FROM events e JOIN organizers o ON o.id = e.organizer_id"
						+ " JOIN organizer_follows f ON f.organizer_id = o.id WHERE e.id = :e AND f.user_id <> o.user_id"
						+ " UNION ALL SELECT f.user_id, 'artist', a.id, a.name, 0 FROM event_artists ea JOIN artists a ON a.id = ea.artist_id"
						+ " JOIN profile_follows f ON f.kind = 'artist' AND f.profile_id = a.id WHERE ea.event_id = :e"
						+ " UNION ALL SELECT f.user_id, 'venue', v.id, v.name, 2 FROM events e JOIN venues v ON v.slug = e.venue_slug"
						+ " JOIN profile_follows f ON f.kind = 'venue' AND f.profile_id = v.id WHERE e.id = :e ORDER BY 5",
				p().addValue("e", eventId))) {
			// Artist first: "Kabza De Small announced…" beats the organiser's name.
			out.putIfAbsent((UUID) r.get("user_id"), new Source((String) r.get("kind"), (UUID) r.get("id"), (String) r.get("name")));
		}
		return out;
	}

	public int announce(Event event) {
		return fanOut(event, "announce");
	}

	public int fanOut(Event event, String alert) {
		int sent = 0;
		for (var e : eventAudience(event.getId()).entrySet()) {
			Source s = e.getValue();
			String text = FollowRules.alertText(alert, s.name(), event.getTitle());
			if (deliver(e.getKey(), s, event.getId(), event.getLat(), event.getLng(), alert, text, event.getSlug())) sent++;
		}
		return sent;
	}

	/** Wall alert: followers of one profile, at most once per profile per day, inside the daily cap. */
	public int wallAlert(String kind, UUID profileId, String name, UUID eventId, String eventTitle) {
		String sql = "organiser".equals(kind)
				? "SELECT user_id FROM organizer_follows WHERE organizer_id = :id"
				: "SELECT user_id FROM profile_follows WHERE kind = :k AND profile_id = :id";
		int sent = 0;
		String text = FollowRules.alertText("wall", name, eventTitle);
		for (UUID u : db.queryForList(sql, p().addValue("k", kind).addValue("id", profileId), UUID.class)) {
			if (deliver(u, new Source(kind, profileId, name), eventId, null, null, "wall", text, null)) sent++;
		}
		return sent;
	}

	/** One alert to one fan: settings, distance, dedupe and the daily cap, then each channel they chose. */
	boolean deliver(UUID userId, Source src, UUID eventId, BigDecimal lat, BigDecimal lng, String alert, String text, String eventSlug) {
		Map<String, Object> s = settingsRow(userId, src);
		if (s != null && Boolean.TRUE.equals(s.get("near_only")) && s.get("lat") != null && !"wall".equals(alert)) {
			if (lat == null || lng == null) return false;
			double km = ((Number) s.get("radius_km")).doubleValue();
			double c1 = ((Number) s.get("lat")).doubleValue(), c2 = ((Number) s.get("lng")).doubleValue();
			if (GeoRadius.within(lat, lng, c1, c2, km, GeoRadius.box(c1, c2, km)) == null) return false;
		}
		OffsetDateTime now = OffsetDateTime.now();
		Long recent = db.queryForObject("SELECT count(*) FROM follow_alerts WHERE user_id = :u AND created_at > now() - interval '24 hours'",
				p().addValue("u", userId), Long.class);
		if (!FollowRules.underDailyCap(recent == null ? 0 : recent)) return false;
		String key = FollowRules.dedupeKey(alert, userId, src.kind(), src.id(), eventId, now);
		int inserted = db.update("INSERT INTO follow_alerts(user_id, kind, profile_id, event_id, alert, dedupe_key)"
				+ " VALUES (:u, :k, :p, :e, :a, :d) ON CONFLICT (dedupe_key) DO NOTHING",
				p().addValue("u", userId).addValue("k", src.kind()).addValue("p", src.id()).addValue("e", eventId)
						.addValue("a", alert).addValue("d", key));
		if (inserted == 0) return false;
		User user = users.findById(userId).orElse(null);
		if (user == null || !user.isActive()) return false;
		String body = eventSlug == null ? text : text + " /events/" + eventSlug;
		String template = "follow_" + alert;
		try {
			if (s == null || Boolean.TRUE.equals(s.get("inapp"))) notify.inApp(user, template, body);
			// Email is logged only until an email provider is configured (NotifyService decides).
			if ((s == null || Boolean.TRUE.equals(s.get("email"))) && user.getEmail() != null && !user.getEmail().isBlank()) {
				notify.email(user, template, body);
			}
			// POPIA s69: SMS and WhatsApp only with this fan's explicit tick for this profile.
			if (s != null && Boolean.TRUE.equals(s.get("whatsapp")) && NotifyService.deliverOnWhatsApp(user)) {
				notify.whatsapp(user, template, body);
			}
			if (s != null && Boolean.TRUE.equals(s.get("sms")) && user.getPhone() != null) {
				notify.deliverTicketSms(user.getId(), user.getPhone(), "Azantix: " + body + " Reply STOP to stop.", "follow alert " + alert);
			}
		} catch (RuntimeException ex) {
			log.warn("Follow alert delivery failed for one fan: {}", ex.getClass().getSimpleName());
		}
		return true;
	}

	private Map<String, Object> settingsRow(UUID userId, Source src) {
		List<Map<String, Object>> rows = db.queryForList("SELECT * FROM follow_settings WHERE user_id = :u AND kind = :k AND profile_id = :id",
				p().addValue("u", userId).addValue("k", src.kind()).addValue("id", src.id()));
		return rows.isEmpty() ? null : rows.get(0);
	}

	// ---------------------------------------------------------------- organiser growth

	public Map<String, Object> growth(UUID organizerId, int days) {
		int d = Math.max(7, Math.min(days, 180));
		List<Map<String, Object>> daily = new ArrayList<>();
		long base = db.queryForObject("SELECT count(*) FROM organizer_follows WHERE organizer_id = :o AND created_at < current_date - :d",
				p().addValue("o", organizerId).addValue("d", d), Long.class);
		long running = base;
		for (Map<String, Object> r : db.queryForList("SELECT g::date AS day, (SELECT count(*) FROM organizer_follows f WHERE f.organizer_id = :o"
				+ " AND f.created_at::date = g::date) AS n FROM generate_series(current_date - :d + 1, current_date, interval '1 day') g ORDER BY 1",
				p().addValue("o", organizerId).addValue("d", d))) {
			long n = ((Number) r.get("n")).longValue();
			running += n;
			daily.add(Map.of("day", r.get("day").toString(), "new", n, "total", running));
		}
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("followerCount", followerCount("organiser", organizerId));
		m.put("days", daily);
		m.put("newInPeriod", running - base);
		return m;
	}
}

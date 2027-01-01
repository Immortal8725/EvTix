package za.vula.api.media;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;
import za.vula.api.common.ApiException;
import za.vula.api.common.CrewProfileRules;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;

@Service
public class MediaService {
	private final NamedParameterJdbcTemplate db;
	private final ImageStore store;

	public MediaService(NamedParameterJdbcTemplate db, ImageStore store) {
		this.db = db;
		this.store = store;
	}

	private static MapSqlParameterSource p(String k, Object v) {
		return new MapSqlParameterSource(k, v);
	}

	private AuthUser me() {
		AuthUser au = AuthUser.current();
		if (au.isStaff()) throw ApiException.forbidden("Door staff sign-ins cannot upload photos");
		return au;
	}

	/** Absolute URL so the app, the website and portfolio links all work with the database fallback too. */
	String absolute(String url) {
		if (url.startsWith("http")) return url;
		try {
			return ServletUriComponentsBuilder.fromCurrentContextPath().path(url).toUriString();
		} catch (IllegalStateException ex) {
			return url;
		}
	}

	record Stored(UUID id, String url, String thumbUrl, int width, int height) {}

	private Stored save(UUID owner, String purpose, String folder, byte[] raw) {
		return save(owner, purpose, folder, ImageProcessor.process(raw));
	}

	private Stored save(UUID owner, String purpose, String folder, ImageProcessor.Processed img) {
		UUID id = UUID.randomUUID();
		String key = purpose + "/" + (folder == null ? "" : folder + "/") + id + ".jpg";
		String thumb = purpose + "/" + (folder == null ? "" : folder + "/") + id + "_t.jpg";
		store.put(key, img.full(), "image/jpeg");
		store.put(thumb, img.thumb(), "image/jpeg");
		db.update("INSERT INTO media_objects (id, purpose, owner_user_id, store, storage_key, thumb_key, width, height, bytes) "
				+ "VALUES (:id, :p, :o, :s, :k, :t, :w, :h, :b)", new MapSqlParameterSource().addValue("id", id).addValue("p", purpose)
				.addValue("o", owner).addValue("s", store.name()).addValue("k", key).addValue("t", thumb)
				.addValue("w", img.width()).addValue("h", img.height()).addValue("b", img.full().length));
		return new Stored(id, absolute(store.url(key)), absolute(store.url(thumb)), img.width(), img.height());
	}

	/** Organisers upload a banner before or after creating the event; the returned URL goes in bannerImageUrl. */
	@Transactional
	public Map<String, Object> uploadBanner(byte[] raw) {
		AuthUser au = me();
		if (!AccessPolicy.isOrganiser(au.role())) throw ApiException.forbidden("Only organisers can upload event posters");
		Stored s = save(au.id(), "banner", null, ImageProcessor.processPoster(raw));
		return Map.of("url", s.url(), "thumbUrl", s.thumbUrl(), "width", s.width(), "height", s.height());
	}

	/**
	 * Replace the poster on an existing event at any time, draft or published (owner or admin only).
	 * A series shares this poster across every session unless a session has its own. The old file is removed
	 * once nothing points at it. Each upload gets a new URL, so share previews and CDNs pick it up straight away.
	 */
	@Transactional
	public Map<String, Object> uploadEventBanner(UUID eventId, byte[] raw) {
		AuthUser au = me();
		if (!organiserOrAdmin(au, eventId)) throw ApiException.forbidden("Not your event");
		String old = db.queryForList("SELECT banner_image_url FROM events WHERE id = :e", p("e", eventId), String.class).stream()
				.findFirst().orElse(null);
		Stored s = save(au.id(), "banner", null, ImageProcessor.processPoster(raw));
		db.update("UPDATE events SET banner_image_url = :u, updated_at = NOW() WHERE id = :e",
				new MapSqlParameterSource().addValue("u", s.url()).addValue("e", eventId));
		releaseBanner(old, s.url());
		return Map.of("url", s.url(), "thumbUrl", s.thumbUrl(), "width", s.width(), "height", s.height());
	}

	/** Optional poster for one session of a series (e.g. a guest speaker week). */
	@Transactional
	public Map<String, Object> uploadSessionBanner(UUID eventId, UUID sessionId, byte[] raw) {
		AuthUser au = me();
		if (!organiserOrAdmin(au, eventId)) throw ApiException.forbidden("Not your event");
		String old = sessionPoster(eventId, sessionId);
		Stored s = save(au.id(), "banner", null, ImageProcessor.processPoster(raw));
		db.update("UPDATE event_sessions SET poster_url = :u WHERE id = :s AND event_id = :e",
				new MapSqlParameterSource().addValue("u", s.url()).addValue("s", sessionId).addValue("e", eventId));
		db.update("UPDATE events SET updated_at = NOW() WHERE id = :e", p("e", eventId));
		releaseBanner(old, s.url());
		return Map.of("url", s.url(), "thumbUrl", s.thumbUrl(), "width", s.width(), "height", s.height());
	}

	/** Back to the series poster for this session. */
	@Transactional
	public Map<String, Object> clearSessionBanner(UUID eventId, UUID sessionId) {
		AuthUser au = me();
		if (!organiserOrAdmin(au, eventId)) throw ApiException.forbidden("Not your event");
		String old = sessionPoster(eventId, sessionId);
		db.update("UPDATE event_sessions SET poster_url = NULL WHERE id = :s AND event_id = :e",
				new MapSqlParameterSource().addValue("s", sessionId).addValue("e", eventId));
		releaseBanner(old, null);
		return Map.of("cleared", true);
	}

	private String sessionPoster(UUID eventId, UUID sessionId) {
		List<Map<String, Object>> r = db.queryForList("SELECT poster_url FROM event_sessions WHERE id = :s AND event_id = :e",
				new MapSqlParameterSource().addValue("s", sessionId).addValue("e", eventId));
		if (r.isEmpty()) throw ApiException.notFound("Session not found");
		return (String) r.get(0).get("poster_url");
	}

	/** Delete a poster we host once no event or session uses it any more. Outside links are left alone. */
	public void releaseBanner(String oldUrl, String newUrl) {
		if (oldUrl == null || oldUrl.equals(newUrl)) return;
		String key = GalleryRules.bannerKey(oldUrl);
		if (key == null) return;
		Long refs = db.queryForObject("SELECT (SELECT COUNT(*) FROM events WHERE banner_image_url = :u)"
				+ " + (SELECT COUNT(*) FROM event_sessions WHERE poster_url = :u)", p("u", oldUrl), Long.class);
		if (refs != null && refs > 0) return;
		db.update("DELETE FROM media_objects WHERE storage_key = :k AND purpose = 'banner'", p("k", key));
		try {
			store.delete(key);
			store.delete(GalleryRules.bannerThumbKey(key));
		} catch (RuntimeException ignored) {
			// The row is gone; a stray object in storage is harmless and never served from our pages.
		}
	}

	boolean organiserOrAdmin(AuthUser au, UUID eventId) {
		if (AccessPolicy.isAdmin(au.role())) return eventExists(eventId);
		Long n = db.queryForObject("SELECT COUNT(*) FROM events e JOIN organizers o ON o.id = e.organizer_id WHERE e.id = :e AND o.user_id = :u",
				new MapSqlParameterSource().addValue("e", eventId).addValue("u", au.id()), Long.class);
		return n != null && n > 0;
	}

	private boolean eventExists(UUID eventId) {
		Long n = db.queryForObject("SELECT COUNT(*) FROM events WHERE id = :e", p("e", eventId), Long.class);
		return n != null && n > 0;
	}

	boolean bookedShooter(AuthUser au, UUID eventId) {
		List<Map<String, Object>> rows = db.queryForList("SELECT cb.role, cm.roles FROM crew_bookings cb JOIN crew_members cm ON cm.id = cb.crew_id "
				+ "WHERE cb.event_id = :e AND cm.user_id = :u AND COALESCE(cm.status, 'active') = 'active' "
				+ "AND cb.status IN ('booked','checked_in','done')", new MapSqlParameterSource().addValue("e", eventId).addValue("u", au.id()));
		return rows.stream().anyMatch(r -> GalleryRules.isShooter((String) r.get("role"), (String) r.get("roles")));
	}

	private OffsetDateTime start(UUID eventId) {
		List<OffsetDateTime> r = db.queryForList("SELECT start_date_time FROM events WHERE id = :e", p("e", eventId), OffsetDateTime.class);
		if (r.isEmpty()) throw ApiException.notFound("Event not found");
		return r.get(0);
	}

	public Map<String, Object> gallery(UUID eventId) {
		OffsetDateTime start = start(eventId);
		List<Map<String, Object>> photos = db.queryForList("SELECT ph.id, ph.caption, ph.uploader_label, ph.created_at, m.storage_key, m.thumb_key, m.width, m.height "
				+ "FROM event_photos ph JOIN media_objects m ON m.id = ph.media_id WHERE ph.event_id = :e ORDER BY ph.created_at DESC", p("e", eventId))
				.stream().map(r -> {
					Map<String, Object> v = new LinkedHashMap<>();
					v.put("id", r.get("id"));
					v.put("url", absolute(store.url((String) r.get("storage_key"))));
					v.put("thumbUrl", absolute(store.url((String) r.get("thumb_key"))));
					v.put("caption", r.get("caption") == null ? "" : r.get("caption"));
					v.put("by", r.get("uploader_label") == null ? "" : r.get("uploader_label"));
					v.put("width", r.get("width"));
					v.put("height", r.get("height"));
					v.put("at", r.get("created_at"));
					return v;
				}).toList();
		Map<String, Object> res = new LinkedHashMap<>();
		res.put("photos", photos);
		res.put("open", !OffsetDateTime.now().isBefore(start));
		boolean canUpload = false, canRemove = false;
		var au = AuthUser.optional().filter(a -> !a.isStaff());
		if (au.isPresent()) {
			canRemove = organiserOrAdmin(au.get(), eventId);
			canUpload = GalleryRules.canUpload(canRemove, !canRemove && bookedShooter(au.get(), eventId));
		}
		res.put("canUpload", canUpload);
		res.put("canRemove", canRemove);
		res.put("max", GalleryRules.MAX_PHOTOS);
		return res;
	}

	@Transactional
	public Map<String, Object> addPhoto(UUID eventId, byte[] raw, String caption) {
		AuthUser au = me();
		OffsetDateTime start = start(eventId);
		boolean organiser = organiserOrAdmin(au, eventId);
		boolean shooter = !organiser && bookedShooter(au, eventId);
		if (!GalleryRules.canUpload(organiser, shooter)) {
			throw ApiException.forbidden("Only the organiser and the photographers hired for this event can add photos");
		}
		GalleryRules.requireOpen(start, OffsetDateTime.now());
		Long n = db.queryForObject("SELECT COUNT(*) FROM event_photos WHERE event_id = :e", p("e", eventId), Long.class);
		GalleryRules.requireRoom(n == null ? 0 : n);
		String cap = GalleryRules.caption(caption);
		Stored s = save(au.id(), "gallery", eventId.toString(), raw);
		String who = db.queryForObject("SELECT COALESCE(first_name, 'Azantix') || COALESCE(' ' || LEFT(last_name, 1) || '.', '') FROM users WHERE id = :u",
				p("u", au.id()), String.class);
		String label = (organiser ? "Organiser" : "Photographer") + " · " + who;
		db.update("INSERT INTO event_photos (event_id, media_id, uploaded_by, uploader_label, caption) VALUES (:e, :m, :u, :l, :c)",
				new MapSqlParameterSource().addValue("e", eventId).addValue("m", s.id()).addValue("u", au.id()).addValue("l", label).addValue("c", cap));
		return gallery(eventId);
	}

	@Transactional
	public Map<String, Object> removePhoto(UUID eventId, UUID photoId) {
		AuthUser au = me();
		if (!organiserOrAdmin(au, eventId)) throw ApiException.forbidden("Only the organiser can remove gallery photos");
		List<Map<String, Object>> r = db.queryForList("SELECT m.id, m.storage_key, m.thumb_key FROM event_photos ph JOIN media_objects m ON m.id = ph.media_id "
				+ "WHERE ph.id = :p AND ph.event_id = :e", new MapSqlParameterSource().addValue("p", photoId).addValue("e", eventId));
		if (r.isEmpty()) throw ApiException.notFound("Photo not found");
		db.update("DELETE FROM event_photos WHERE id = :p", p("p", photoId));
		db.update("DELETE FROM media_objects WHERE id = :m", p("m", r.get(0).get("id")));
		store.delete((String) r.get(0).get("storage_key"));
		store.delete((String) r.get(0).get("thumb_key"));
		return gallery(eventId);
	}

	/** Crew upload a portfolio photo straight from the phone; it becomes a "photo" portfolio item. */
	@Transactional
	public Map<String, Object> addPortfolioPhoto(byte[] raw, String caption) {
		AuthUser au = me();
		List<Map<String, Object>> c = db.queryForList("SELECT id FROM crew_members WHERE user_id = :u", p("u", au.id()));
		if (c.isEmpty()) throw ApiException.notFound("You are not on the Azantix crew list yet");
		Long n = db.queryForObject("SELECT COUNT(*) FROM crew_portfolio WHERE crew_id = :c", p("c", c.get(0).get("id")), Long.class);
		if (n != null && n >= CrewProfileRules.MAX_PORTFOLIO) throw ApiException.bad("Portfolios hold up to " + CrewProfileRules.MAX_PORTFOLIO + " items");
		String cap = CrewProfileRules.text(caption, 160, "Caption");
		Stored s = save(au.id(), "portfolio", null, raw);
		db.update("INSERT INTO crew_portfolio (crew_id, kind, url, caption) VALUES (:c, 'photo', :u, :cap)",
				new MapSqlParameterSource().addValue("c", c.get(0).get("id")).addValue("u", s.url()).addValue("cap", cap));
		return Map.of("url", s.url(), "thumbUrl", s.thumbUrl());
	}

	public static final String POST_PURPOSE = "post";
	/** Signed-in members, shops and organisers can upload this many post/shop photos per rolling day. */
	public static final int POST_UPLOADS_PER_DAY = 150;

	/**
	 * Any signed-in member (not just organisers) uploads a photo for a post, a shop logo/cover, or a menu/service item.
	 * The bytes are checked by magic bytes (JPG, PNG or WebP, up to 5 MB), EXIF/GPS is stripped, and the image is
	 * re-encoded to a web-sized JPEG. The returned URL is saved in social_posts.image_url, shops.logo_url, etc.
	 */
	@Transactional
	public Map<String, Object> uploadPostImage(byte[] raw) {
		AuthUser au = me();
		Long recent = db.queryForObject(
				"SELECT COUNT(*) FROM media_objects WHERE owner_user_id = :u AND purpose = :p AND created_at > NOW() - INTERVAL '1 day'",
				new MapSqlParameterSource("u", au.id()).addValue("p", POST_PURPOSE), Long.class);
		if (recent != null && recent >= POST_UPLOADS_PER_DAY) {
			throw ApiException.bad("You have uploaded a lot of photos today. Please try again tomorrow.");
		}
		Stored s = save(au.id(), POST_PURPOSE, null, ImageProcessor.processPoster(raw));
		// Database fallback: keep our own media path relative so it loads through the website's /api proxy on any host.
		return Map.of("url", siteRelative(s.url()), "thumbUrl", siteRelative(s.thumbUrl()), "width", s.width(), "height", s.height());
	}

	/** Turns http://host/api/v1/media/... (database fallback) into /api/v1/media/...; Supabase https URLs stay as they are. */
	static String siteRelative(String url) {
		if (url == null || url.startsWith("https://")) return url;
		int i = url.indexOf("/api/v1/media/");
		return i >= 0 ? url.substring(i) : url;
	}

	/** Content type for a database-fallback object: videos keep their stored type, everything else is JPEG. */
	public String readContentType(String key) {
		if (key != null && key.startsWith("posts/video/") && store instanceof DbImageStore dbs) {
			String t = dbs.contentType(key);
			if ("video/mp4".equals(t) || "video/webm".equals(t) || "video/quicktime".equals(t)) return t;
		}
		return "image/jpeg";
	}

	/** Serves the database fallback store. Supabase objects are served by Supabase directly. */
	public byte[] read(String key) {
		if (!GalleryRules.safeKey(key) || !(store instanceof DbImageStore dbs)) throw ApiException.notFound("Photo not found");
		byte[] b = dbs.read(key);
		if (b == null) throw ApiException.notFound("Photo not found");
		return b;
	}

	public String storeName() {
		return store.name();
	}
}

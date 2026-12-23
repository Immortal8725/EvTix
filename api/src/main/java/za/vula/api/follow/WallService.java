package za.vula.api.follow;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;
import za.vula.api.media.ImageProcessor;
import za.vula.api.media.ImageStore;
import za.vula.api.security.AccessPolicy;

/** Owners post updates or short videos. Fans can view, share and report. */
@Service
public class WallService {
	private final NamedParameterJdbcTemplate db;
	private final FollowService follows;
	private final ImageStore store;

	public WallService(NamedParameterJdbcTemplate db, FollowService follows, ImageStore store) {
		this.db = db;
		this.follows = follows;
		this.store = store;
	}

	public List<Map<String, Object>> wall(String kind, UUID profileId) {
		List<Map<String, Object>> out = new ArrayList<>();
		for (Map<String, Object> r : db.queryForList("SELECT w.*, e.slug AS event_slug, e.title AS event_title FROM wall_posts w"
				+ " LEFT JOIN events e ON e.id = w.event_id AND e.status = 'published' AND coalesce(e.student_gated, false) = false"
				+ " WHERE w.kind = :k AND w.profile_id = :p AND w.status = 'live' AND (w.event_id IS NULL OR e.id IS NOT NULL) ORDER BY w.created_at DESC LIMIT 30",
				FollowService.p().addValue("k", kind).addValue("p", profileId))) {
			out.add(view(r));
		}
		return out;
	}

	static Map<String, Object> view(Map<String, Object> r) {
		Map<String, Object> m = new LinkedHashMap<>();
		String source = (String) r.get("source");
		m.put("id", r.get("id"));
		m.put("source", source);
		if ("update".equals(source)) {
			// Text-only: no embed URL or player.
		} else if (!"upload".equals(source)) {
			WallRules.Embed e = new WallRules.Embed(source, (String) r.get("embed_id"));
			m.put("embedUrl", e.embedUrl());
			m.put("watchUrl", e.watchUrl());
		} else {
			m.put("videoUrl", r.get("video_url"));
			m.put("posterUrl", r.get("poster_url"));
			m.put("durationSeconds", r.get("duration_seconds"));
		}
		m.put("caption", r.get("caption"));
		m.put("createdAt", FollowService.iso(r.get("created_at")));
		if (r.get("event_slug") != null) m.put("event", Map.of("slug", r.get("event_slug"), "title", r.get("event_title")));
		return m;
	}

	private UUID linkedEvent(Map<String, Object> profile, Object raw) {
		if (raw == null || String.valueOf(raw).isBlank()) return null;
		UUID id = UUID.fromString(String.valueOf(raw));
		boolean ok = follows.upcoming((String) profile.get("kind"), (UUID) profile.get("id"), (String) profile.get("slug"))
				.stream().anyMatch(e -> id.equals(e.get("id")));
		if (!ok) throw ApiException.bad("Link the post to one of this profile's upcoming public events");
		return id;
	}

	/** Newest public posts from profiles currently followed by the signed-in fan. */
	public List<Map<String, Object>> followedUpdates(User user) {
		List<Map<String, Object>> out = new ArrayList<>();
		String sql = """
				WITH followed AS (
				    SELECT 'organiser' AS kind, o.id, o.business_name AS name, o.slug
				    FROM organizer_follows f JOIN organizers o ON o.id = f.organizer_id
				    WHERE f.user_id = :u AND lower(o.status) = 'approved' AND o.slug IS NOT NULL
				    UNION ALL
				    SELECT 'artist', a.id, a.name, a.slug
				    FROM profile_follows f JOIN artists a ON a.id = f.profile_id
				    WHERE f.user_id = :u AND f.kind = 'artist' AND a.slug IS NOT NULL
				    UNION ALL
				    SELECT 'venue', v.id, v.name, v.slug
				    FROM profile_follows f JOIN venues v ON v.id = f.profile_id
				    WHERE f.user_id = :u AND f.kind = 'venue' AND v.slug IS NOT NULL
				)
				SELECT w.*, f.name AS profile_name, f.slug AS profile_slug, e.slug AS event_slug, e.title AS event_title
				FROM followed f JOIN wall_posts w ON w.kind = f.kind AND w.profile_id = f.id
				LEFT JOIN events e ON e.id = w.event_id AND e.status = 'published'
				    AND coalesce(e.student_gated, false) = false
				WHERE w.status = 'live' AND (w.event_id IS NULL OR e.id IS NOT NULL)
				ORDER BY w.created_at DESC, w.id DESC LIMIT 30
				""";
		for (Map<String, Object> r : db.queryForList(sql, FollowService.p().addValue("u", user.getId()))) {
			Map<String, Object> m = view(r);
			m.put("profile", Map.of("kind", r.get("kind"), "name", r.get("profile_name"), "slug", r.get("profile_slug")));
			out.add(m);
		}
		return out;
	}

	@Transactional
	public Map<String, Object> addUpdate(User user, String kind, UUID profileId, Map<String, Object> body) {
		Map<String, Object> profile = follows.resolveById(kind, profileId);
		follows.requireManage(user, profile);
		String text = WallRules.updateText(body.get("text"));
		UUID eventId = linkedEvent(profile, body.get("eventId"));
		UUID id = UUID.randomUUID();
		db.update("INSERT INTO wall_posts(id, kind, profile_id, author_user_id, source, caption, event_id)"
				+ " VALUES (:id, :k, :p, :u, 'update', :c, :e)",
				FollowService.p().addValue("id", id).addValue("k", profile.get("kind")).addValue("p", profileId)
						.addValue("u", user.getId()).addValue("c", text).addValue("e", eventId));
		// Publishing to Following does not send an SMS, WhatsApp message, or email.
		return one(id);
	}

	private String title(UUID eventId) {
		if (eventId == null) return null;
		return db.queryForObject("SELECT title FROM events WHERE id = :e", FollowService.p().addValue("e", eventId), String.class);
	}

	@Transactional
	public Map<String, Object> addEmbed(User user, String kind, UUID profileId, Map<String, Object> body) {
		Map<String, Object> profile = follows.resolveById(kind, profileId);
		follows.requireManage(user, profile);
		WallRules.Embed e = WallRules.parseEmbed((String) body.get("url"));
		String caption = WallRules.caption((String) body.get("caption"));
		UUID eventId = linkedEvent(profile, body.get("eventId"));
		UUID id = UUID.randomUUID();
		db.update("INSERT INTO wall_posts(id, kind, profile_id, author_user_id, source, embed_id, caption, event_id)"
				+ " VALUES (:id, :k, :p, :u, :s, :x, :c, :e)",
				FollowService.p().addValue("id", id).addValue("k", profile.get("kind")).addValue("p", profileId).addValue("u", user.getId())
						.addValue("s", e.source()).addValue("x", e.id()).addValue("c", caption).addValue("e", eventId));
		follows.wallAlert((String) profile.get("kind"), profileId, (String) profile.get("name"), eventId, title(eventId));
		return one(id);
	}

	@Transactional
	public Map<String, Object> upload(User user, String kind, UUID profileId, byte[] video, byte[] poster, Integer claimedSeconds,
			String captionRaw, String eventRaw) {
		Map<String, Object> profile = follows.resolveById(kind, profileId);
		follows.requireManage(user, profile);
		String type = WallRules.videoType(video, video.length);
		Integer parsed = "video/mp4".equals(type) ? WallRules.mp4Seconds(video) : null;
		int seconds = WallRules.requireDuration(parsed, claimedSeconds);
		if (poster == null || poster.length == 0) throw ApiException.bad("Add a poster image (the still shown before play)");
		if (poster.length > ImageProcessor.MAX_BYTES) throw ApiException.bad("The poster image is too big");
		ImageProcessor.Processed img = ImageProcessor.process(poster);
		String caption = WallRules.caption(captionRaw);
		UUID eventId = linkedEvent(profile, eventRaw);
		UUID id = UUID.randomUUID();
		String base = "wall/" + profile.get("kind") + "/" + profileId + "/" + id;
		String videoKey = base + ("video/mp4".equals(type) ? ".mp4" : ".webm");
		String posterKey = base + "-poster.jpg";
		store.put(videoKey, video, type);
		store.put(posterKey, img.thumb(), "image/jpeg");
		db.update("INSERT INTO wall_posts(id, kind, profile_id, author_user_id, source, video_key, video_url, poster_key, poster_url,"
				+ " duration_seconds, size_bytes, caption, event_id) VALUES (:id, :k, :p, :u, 'upload', :vk, :vu, :pk, :pu, :d, :sz, :c, :e)",
				FollowService.p().addValue("id", id).addValue("k", profile.get("kind")).addValue("p", profileId).addValue("u", user.getId())
						.addValue("vk", videoKey).addValue("vu", store.url(videoKey)).addValue("pk", posterKey).addValue("pu", store.url(posterKey))
						.addValue("d", seconds).addValue("sz", (long) video.length).addValue("c", caption).addValue("e", eventId));
		follows.wallAlert((String) profile.get("kind"), profileId, (String) profile.get("name"), eventId, title(eventId));
		return one(id);
	}

	Map<String, Object> one(UUID id) {
		return view(db.queryForMap("SELECT w.*, e.slug AS event_slug, e.title AS event_title FROM wall_posts w"
				+ " LEFT JOIN events e ON e.id = w.event_id AND e.status = 'published' AND coalesce(e.student_gated, false) = false"
				+ " WHERE w.id = :id",
				FollowService.p().addValue("id", id)));
	}

	private Map<String, Object> post(UUID id) {
		List<Map<String, Object>> r = db.queryForList("SELECT * FROM wall_posts WHERE id = :id", FollowService.p().addValue("id", id));
		if (r.isEmpty()) throw ApiException.notFound("Video not found");
		return r.get(0);
	}

	/** Owner delete removes the stored files too (free storage is small). */
	@Transactional
	public Map<String, Object> delete(User user, UUID postId) {
		Map<String, Object> p = post(postId);
		Map<String, Object> profile = follows.resolveById((String) p.get("kind"), (UUID) p.get("profile_id"));
		if (!follows.canManage(user, profile) && !AccessPolicy.isAdmin(user.getRole())) throw ApiException.forbidden("Only the profile owner can delete this");
		purgeFiles(p);
		db.update("UPDATE wall_posts SET status = 'deleted', video_key = NULL, video_url = NULL, poster_key = NULL, poster_url = NULL WHERE id = :id",
				FollowService.p().addValue("id", postId));
		return Map.of("deleted", true);
	}

	private void purgeFiles(Map<String, Object> p) {
		for (String k : new String[] {"video_key", "poster_key"}) {
			Object key = p.get(k);
			if (key != null) {
				try {
					store.delete(key.toString());
				} catch (RuntimeException ignored) {
					// The nightly media clean-up can retry.
				}
			}
		}
	}

	@Transactional
	public Map<String, Object> report(User user, UUID postId, String reason) {
		Map<String, Object> p = post(postId);
		if (!"live".equals(p.get("status"))) return Map.of("reported", true);
		String r = WallRules.reportReason(reason);
		int n = db.update("INSERT INTO wall_reports(post_id, user_id, reason) VALUES (:p, :u, :r) ON CONFLICT DO NOTHING",
				FollowService.p().addValue("p", postId).addValue("u", user.getId()).addValue("r", r));
		if (n > 0) {
			db.update("UPDATE wall_posts SET report_count = report_count + 1,"
					+ " status = CASE WHEN report_count + 1 >= :max THEN 'removed' ELSE status END,"
					+ " removed_reason = CASE WHEN report_count + 1 >= :max THEN 'auto-hidden after reports' ELSE removed_reason END WHERE id = :p",
					FollowService.p().addValue("p", postId).addValue("max", WallRules.AUTO_HIDE_REPORTS));
		}
		return Map.of("reported", true, "message", "Thanks. An Azantix admin will look at it.");
	}

	public List<Map<String, Object>> reported() {
		List<Map<String, Object>> out = new ArrayList<>();
		for (Map<String, Object> r : db.queryForList("SELECT w.*, NULL AS event_slug, NULL AS event_title FROM wall_posts w"
				+ " WHERE w.report_count > 0 AND w.status <> 'deleted' ORDER BY w.report_count DESC, w.created_at DESC LIMIT 100", FollowService.p())) {
			Map<String, Object> m = view(r);
			m.put("kind", r.get("kind"));
			m.put("profileId", r.get("profile_id"));
			m.put("status", r.get("status"));
			m.put("reportCount", r.get("report_count"));
			out.add(m);
		}
		return out;
	}

	/** Admin takedown (or restore after a false alarm). */
	@Transactional
	public Map<String, Object> takedown(User admin, UUID postId, boolean remove, String reason) {
		if (!AccessPolicy.isAdmin(admin.getRole())) throw ApiException.forbidden("Admins only");
		Map<String, Object> p = post(postId);
		if ("deleted".equals(p.get("status"))) throw ApiException.bad("Already deleted");
		db.update("UPDATE wall_posts SET status = :s, removed_reason = :r WHERE id = :id",
				FollowService.p().addValue("s", remove ? "removed" : "live").addValue("r", remove ? reason : null).addValue("id", postId));
		return Map.of("status", remove ? "removed" : "live");
	}
}

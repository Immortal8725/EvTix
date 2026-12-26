package za.vula.api.ratings;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.shop.ShopRules;
import za.vula.api.social.SocialService;

/**
 * Event ratings &amp; reviews (1-5 stars, optional short comment and photo), organiser rating badges, and
 * ratings for public RSVP gatherings (Churches &amp; Faith and other public gatherings).
 * Mirrors the Services &amp; Shops review pattern (shop_ratings): one review per person, upserted.
 */
@Service
public class EventRatingService {
	public static final int MAX_COMMENT = 500;

	private final NamedParameterJdbcTemplate db;
	private final SocialService socialService;

	public EventRatingService(NamedParameterJdbcTemplate db, SocialService socialService) {
		this.db = db;
		this.socialService = socialService;
	}

	public record RateRequest(Integer stars, String comment, String photoUrl) {}

	public record Summary(Double average, int count) {
		public static final Summary NONE = new Summary(null, 0);
	}

	// ---- Events -------------------------------------------------------------------------------

	private record EventRow(UUID id, UUID organizerId, UUID organizerUserId, String status) {}

	private EventRow requireEvent(String idOrSlug) {
		if (idOrSlug == null || idOrSlug.isBlank()) {
			throw ApiException.notFound("Event not found");
		}
		String key = idOrSlug.trim();
		UUID id = null;
		try {
			id = UUID.fromString(key);
		} catch (IllegalArgumentException ignored) {
			// slug
		}
		List<EventRow> rows = db.query("""
				SELECT e.id, e.organizer_id, e.status, o.user_id AS organizer_user_id
				FROM events e
				LEFT JOIN organizers o ON o.id = e.organizer_id
				WHERE e.id = :id OR e.slug = :slug
				LIMIT 1
				""", new MapSqlParameterSource("id", id).addValue("slug", key),
				(rs, i) -> new EventRow(rs.getObject("id", UUID.class), rs.getObject("organizer_id", UUID.class),
						rs.getObject("organizer_user_id", UUID.class), rs.getString("status")));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Event not found");
		}
		return rows.get(0);
	}

	public Map<String, Object> eventRatings(String idOrSlug, UUID viewerId) {
		EventRow e = requireEvent(idOrSlug);
		return eventRatingsBody(e, viewerId);
	}

	private Map<String, Object> eventRatingsBody(EventRow e, UUID viewerId) {
		List<Map<String, Object>> ratings = db.query("""
				SELECT r.*, up.handle AS reviewer_handle, up.display_name AS reviewer_name, up.avatar_url AS reviewer_avatar_url
				FROM event_ratings r
				LEFT JOIN user_profiles up ON up.user_id = r.user_id
				WHERE r.event_id = :eid
				ORDER BY r.updated_at DESC, r.created_at DESC
				LIMIT 50
				""", Map.of("eid", e.id()), (rs, i) -> mapRating(rs));
		Summary s = eventSummary(e.id());
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("eventId", e.id().toString());
		out.put("averageRating", s.average());
		out.put("ratingCount", s.count());
		out.put("myRating", viewerId == null ? null : myEventRating(e.id(), viewerId));
		boolean organiser = viewerId != null && viewerId.equals(e.organizerUserId());
		out.put("canRate", viewerId != null && !organiser && "published".equals(e.status()));
		out.put("isOrganiser", organiser);
		out.put("ratings", ratings);
		Summary org = e.organizerId() == null ? Summary.NONE
				: organiserSummaries(List.of(e.organizerId())).getOrDefault(e.organizerId(), Summary.NONE);
		out.put("organiserAverageRating", org.average());
		out.put("organiserRatingCount", org.count());
		return out;
	}

	private Map<String, Object> myEventRating(UUID eventId, UUID userId) {
		List<Map<String, Object>> rows = db.query("""
				SELECT r.*, up.handle AS reviewer_handle, up.display_name AS reviewer_name, up.avatar_url AS reviewer_avatar_url
				FROM event_ratings r
				LEFT JOIN user_profiles up ON up.user_id = r.user_id
				WHERE r.event_id = :eid AND r.user_id = :uid
				""", new MapSqlParameterSource("eid", eventId).addValue("uid", userId), (rs, i) -> mapRating(rs));
		return rows.isEmpty() ? null : rows.get(0);
	}

	@Transactional
	public Map<String, Object> rateEvent(UUID userId, String idOrSlug, RateRequest req) {
		EventRow e = requireEvent(idOrSlug);
		if (!"published".equals(e.status())) {
			throw ApiException.bad("This event is not open for ratings.");
		}
		if (e.organizerUserId() != null && e.organizerUserId().equals(userId)) {
			throw ApiException.forbidden("You cannot rate your own event.");
		}
		Clean c = clean(req);
		socialService.ensureProfile(userId);
		db.update("""
				INSERT INTO event_ratings (id, event_id, user_id, stars, comment, photo_url)
				VALUES (:id, :eid, :uid, :stars, :comment, :photo)
				ON CONFLICT (event_id, user_id)
				DO UPDATE SET stars = EXCLUDED.stars,
				              comment = EXCLUDED.comment,
				              photo_url = CASE WHEN :photoProvided THEN EXCLUDED.photo_url ELSE event_ratings.photo_url END,
				              updated_at = NOW()
				""", new MapSqlParameterSource("id", UUID.randomUUID())
				.addValue("eid", e.id())
				.addValue("uid", userId)
				.addValue("stars", c.stars())
				.addValue("comment", c.comment())
				.addValue("photo", c.photoUrl())
				.addValue("photoProvided", c.photoProvided()));
		return eventRatingsBody(e, userId);
	}

	@Transactional
	public Map<String, Object> deleteMyEventRating(UUID userId, String idOrSlug) {
		EventRow e = requireEvent(idOrSlug);
		db.update("DELETE FROM event_ratings WHERE event_id = :eid AND user_id = :uid",
				new MapSqlParameterSource("eid", e.id()).addValue("uid", userId));
		return eventRatingsBody(e, userId);
	}

	public Summary eventSummary(UUID eventId) {
		return eventSummaries(List.of(eventId)).getOrDefault(eventId, Summary.NONE);
	}

	/** One grouped query for a whole list of events (no N+1). */
	public Map<UUID, Summary> eventSummaries(Collection<UUID> eventIds) {
		if (eventIds == null || eventIds.isEmpty()) return Map.of();
		Map<UUID, Summary> out = new HashMap<>();
		db.query("""
				SELECT event_id, AVG(stars) AS avg_stars, COUNT(*) AS cnt
				FROM event_ratings WHERE event_id IN (:ids) GROUP BY event_id
				""", Map.of("ids", eventIds), rs -> {
			out.put(rs.getObject("event_id", UUID.class), summary(rs.getBigDecimal("avg_stars"), rs.getInt("cnt")));
		});
		return out;
	}

	/** Organiser rating across every rating on every event by that organiser. One grouped query. */
	public Map<UUID, Summary> organiserSummaries(Collection<UUID> organizerIds) {
		if (organizerIds == null || organizerIds.isEmpty()) return Map.of();
		Map<UUID, Summary> out = new HashMap<>();
		db.query("""
				SELECT e.organizer_id, AVG(r.stars) AS avg_stars, COUNT(*) AS cnt
				FROM event_ratings r
				JOIN events e ON e.id = r.event_id
				WHERE e.organizer_id IN (:ids)
				GROUP BY e.organizer_id
				""", Map.of("ids", organizerIds), rs -> {
			out.put(rs.getObject("organizer_id", UUID.class), summary(rs.getBigDecimal("avg_stars"), rs.getInt("cnt")));
		});
		return out;
	}

	public Map<String, Object> organiserRatingSummary(String idOrSlug) {
		if (idOrSlug == null || idOrSlug.isBlank()) throw ApiException.notFound("Organiser not found");
		UUID id = null;
		try {
			id = UUID.fromString(idOrSlug.trim());
		} catch (IllegalArgumentException ignored) {
			// slug
		}
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT id, slug, business_name FROM organizers WHERE (id = :id OR slug = :slug) AND lower(status) = 'approved' LIMIT 1",
				new MapSqlParameterSource("id", id).addValue("slug", idOrSlug.trim()));
		if (rows.isEmpty()) throw ApiException.notFound("Organiser not found");
		UUID orgId = (UUID) rows.get(0).get("id");
		Summary s = organiserSummaries(List.of(orgId)).getOrDefault(orgId, Summary.NONE);
		Integer eventsRated = db.queryForObject("""
				SELECT COUNT(DISTINCT r.event_id) FROM event_ratings r JOIN events e ON e.id = r.event_id
				WHERE e.organizer_id = :id
				""", Map.of("id", orgId), Integer.class);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("organizerId", orgId.toString());
		out.put("organiserAverageRating", s.average());
		out.put("organiserRatingCount", s.count());
		out.put("eventsRated", eventsRated == null ? 0 : eventsRated);
		return out;
	}

	// ---- Public RSVP gatherings (Churches & Faith and other public gatherings) -------------------

	private record GatheringRow(UUID id, String slug, UUID hostUserId, String visibility) {}

	private GatheringRow requireGathering(String slug) {
		if (slug == null || slug.isBlank()) throw ApiException.notFound("Gathering not found.");
		List<GatheringRow> rows = db.query(
				"SELECT id, slug, host_user_id, visibility FROM rsvp_gatherings WHERE slug = :slug",
				Map.of("slug", slug.trim()),
				(rs, i) -> new GatheringRow(rs.getObject("id", UUID.class), rs.getString("slug"),
						rs.getObject("host_user_id", UUID.class), rs.getString("visibility")));
		if (rows.isEmpty()) throw ApiException.notFound("Gathering not found.");
		return rows.get(0);
	}

	public static boolean isPublic(String visibility) {
		return "PUBLIC".equalsIgnoreCase(visibility);
	}

	private static void requirePublic(GatheringRow g) {
		if (!isPublic(g.visibility())) {
			throw ApiException.forbidden("Private and invite-only gatherings are not rated.");
		}
	}

	public Map<String, Object> gatheringRatings(String slug, UUID viewerId) {
		GatheringRow g = requireGathering(slug);
		// Invite-only gatherings never expose ratings; answer as if there is nothing to rate.
		if (!isPublic(g.visibility())) {
			Map<String, Object> out = new LinkedHashMap<>();
			out.put("gatheringId", g.id().toString());
			out.put("rateable", false);
			out.put("averageRating", null);
			out.put("ratingCount", 0);
			out.put("myRating", null);
			out.put("canRate", false);
			out.put("ratings", List.of());
			return out;
		}
		return gatheringRatingsBody(g, viewerId);
	}

	private Map<String, Object> gatheringRatingsBody(GatheringRow g, UUID viewerId) {
		List<Map<String, Object>> ratings = db.query("""
				SELECT r.*, up.handle AS reviewer_handle, up.display_name AS reviewer_name, up.avatar_url AS reviewer_avatar_url
				FROM rsvp_gathering_ratings r
				LEFT JOIN user_profiles up ON up.user_id = r.user_id
				WHERE r.gathering_id = :gid
				ORDER BY r.updated_at DESC, r.created_at DESC
				LIMIT 50
				""", Map.of("gid", g.id()), (rs, i) -> mapRating(rs));
		Summary s = gatheringSummaries(List.of(g.id())).getOrDefault(g.id(), Summary.NONE);
		boolean host = viewerId != null && viewerId.equals(g.hostUserId());
		Map<String, Object> mine = null;
		if (viewerId != null) {
			for (Map<String, Object> r : ratings) {
				if (viewerId.toString().equals(r.get("userId"))) mine = r;
			}
		}
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("gatheringId", g.id().toString());
		out.put("rateable", true);
		out.put("averageRating", s.average());
		out.put("ratingCount", s.count());
		out.put("myRating", mine);
		out.put("canRate", viewerId != null && !host);
		out.put("isHost", host);
		out.put("ratings", ratings);
		return out;
	}

	@Transactional
	public Map<String, Object> rateGathering(UUID userId, String slug, RateRequest req) {
		GatheringRow g = requireGathering(slug);
		requirePublic(g);
		if (g.hostUserId() != null && g.hostUserId().equals(userId)) {
			throw ApiException.forbidden("You cannot rate your own gathering.");
		}
		Clean c = clean(req);
		socialService.ensureProfile(userId);
		db.update("""
				INSERT INTO rsvp_gathering_ratings (id, gathering_id, user_id, stars, comment, photo_url)
				VALUES (:id, :gid, :uid, :stars, :comment, :photo)
				ON CONFLICT (gathering_id, user_id)
				DO UPDATE SET stars = EXCLUDED.stars,
				              comment = EXCLUDED.comment,
				              photo_url = CASE WHEN :photoProvided THEN EXCLUDED.photo_url ELSE rsvp_gathering_ratings.photo_url END,
				              updated_at = NOW()
				""", new MapSqlParameterSource("id", UUID.randomUUID())
				.addValue("gid", g.id())
				.addValue("uid", userId)
				.addValue("stars", c.stars())
				.addValue("comment", c.comment())
				.addValue("photo", c.photoUrl())
				.addValue("photoProvided", c.photoProvided()));
		return gatheringRatingsBody(g, userId);
	}

	@Transactional
	public Map<String, Object> deleteMyGatheringRating(UUID userId, String slug) {
		GatheringRow g = requireGathering(slug);
		requirePublic(g);
		db.update("DELETE FROM rsvp_gathering_ratings WHERE gathering_id = :gid AND user_id = :uid",
				new MapSqlParameterSource("gid", g.id()).addValue("uid", userId));
		return gatheringRatingsBody(g, userId);
	}

	public Map<UUID, Summary> gatheringSummaries(Collection<UUID> gatheringIds) {
		if (gatheringIds == null || gatheringIds.isEmpty()) return Map.of();
		Map<UUID, Summary> out = new HashMap<>();
		db.query("""
				SELECT gathering_id, AVG(stars) AS avg_stars, COUNT(*) AS cnt
				FROM rsvp_gathering_ratings WHERE gathering_id IN (:ids) GROUP BY gathering_id
				""", Map.of("ids", gatheringIds), rs -> {
			out.put(rs.getObject("gathering_id", UUID.class), summary(rs.getBigDecimal("avg_stars"), rs.getInt("cnt")));
		});
		return out;
	}

	// ---- helpers ------------------------------------------------------------------------------

	private record Clean(int stars, String comment, String photoUrl, boolean photoProvided) {}

	static Clean clean(RateRequest req) {
		if (req == null) throw ApiException.bad("Rating is required.");
		int stars = ShopRules.requireStars(req.stars());
		String comment = req.comment() == null ? null : req.comment().trim();
		if (comment != null && comment.length() > MAX_COMMENT) {
			throw ApiException.bad("Keep your review under " + MAX_COMMENT + " characters.");
		}
		if (comment != null && comment.isEmpty()) comment = null;
		boolean provided = req.photoUrl() != null;
		String photo = ShopRules.cleanReviewPhotoUrl(req.photoUrl());
		return new Clean(stars, comment, photo, provided);
	}

	static Summary summary(BigDecimal avg, int count) {
		if (avg == null || count <= 0) return Summary.NONE;
		return new Summary(avg.setScale(1, RoundingMode.HALF_UP).doubleValue(), count);
	}

	private static Map<String, Object> mapRating(java.sql.ResultSet rs) throws java.sql.SQLException {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", rs.getObject("id", UUID.class).toString());
		m.put("userId", rs.getObject("user_id", UUID.class).toString());
		m.put("stars", rs.getInt("stars"));
		m.put("comment", rs.getString("comment"));
		m.put("photoUrl", rs.getString("photo_url"));
		m.put("reviewerName", rs.getString("reviewer_name"));
		m.put("reviewerHandle", rs.getString("reviewer_handle"));
		m.put("reviewerAvatarUrl", rs.getString("reviewer_avatar_url"));
		m.put("createdAt", rs.getObject("created_at", OffsetDateTime.class));
		m.put("updatedAt", rs.getObject("updated_at", OffsetDateTime.class));
		return m;
	}

}

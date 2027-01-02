package za.vula.api.shop;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.organizer.tier.OrganizerTierRules;
import za.vula.api.shop.WallAndRepostRules.PostAs;
import za.vula.api.shop.WallAndRepostRules.RepostTargetKind;
import za.vula.api.social.SocialService;

@Service
public class SocialPostService {
	public static final String POST_SELECT_BASE = """
			SELECT p.*,
			       up.handle AS author_handle,
			       up.display_name AS author_name,
			       up.avatar_url AS author_avatar_url,
			       s.slug AS shop_slug,
			       s.name AS shop_name,
			       s.shop_type AS shop_type,
			       os.tier AS organizer_sub_tier,
			       os.status AS organizer_sub_status,
			       os.expires_at AS organizer_sub_expires_at,
			       CASE WHEN :viewerId::uuid IS NOT NULL AND EXISTS (
			         SELECT 1 FROM social_post_likes spl WHERE spl.post_id = p.id AND spl.user_id = :viewerId::uuid
			       ) OR (:viewerId::uuid IS NOT NULL AND EXISTS (
			         SELECT 1 FROM social_post_reactions spr0 WHERE spr0.post_id = p.id AND spr0.user_id = :viewerId::uuid
			       )) THEN TRUE ELSE FALSE END AS liked_by_me,
			       (SELECT spr.emoji FROM social_post_reactions spr
			          WHERE spr.post_id = p.id AND :viewerId::uuid IS NOT NULL AND spr.user_id = :viewerId::uuid) AS my_reaction,
			       (SELECT COUNT(*) FROM social_post_reactions x WHERE x.post_id = p.id AND x.emoji = 'HEART') AS rc_heart,
			       (SELECT COUNT(*) FROM social_post_reactions x WHERE x.post_id = p.id AND x.emoji = 'FIRE') AS rc_fire,
			       (SELECT COUNT(*) FROM social_post_reactions x WHERE x.post_id = p.id AND x.emoji = 'CLAP') AS rc_clap,
			       (SELECT COUNT(*) FROM social_post_reactions x WHERE x.post_id = p.id AND x.emoji = 'LAUGH') AS rc_laugh,
			       (SELECT COUNT(*) FROM social_post_reactions x WHERE x.post_id = p.id AND x.emoji = 'HYPE') AS rc_hype,
			       rp.id AS rp_id,
			       rp.caption AS rp_caption,
			       rp.image_url AS rp_image_url,
			       rp.city AS rp_city,
			       rp.author_role_badge AS rp_role_badge,
			       rp.created_at AS rp_created_at,
			       rup.handle AS rp_author_handle,
			       rup.display_name AS rp_author_name,
			       rup.avatar_url AS rp_author_avatar_url,
			       rshop.id AS rshop_id,
			       rshop.slug AS rshop_slug,
			       rshop.name AS rshop_name,
			       rshop.shop_type AS rshop_type,
			       rshop.city AS rshop_city,
			       rshop.cover_url AS rshop_cover_url,
			       rshop.logo_url AS rshop_logo_url,
			       rshop.rating_avg AS rshop_rating_avg,
			       rshop.rating_count AS rshop_rating_count,
			       rshop.urgent_available AS rshop_urgent_available,
			       rev.id AS rev_id,
			       rev.slug AS rev_slug,
			       rev.title AS rev_title,
			       rev.category AS rev_category,
			       rev.city AS rev_city,
			       rev.venue_name AS rev_venue_name,
			       rev.start_date_time AS rev_start_date_time,
			       rev.banner_image_url AS rev_banner_image_url,
			       lev.id AS lev_id,
			       lev.slug AS lev_slug,
			       lev.title AS lev_title,
			       lev.category AS lev_category,
			       lev.city AS lev_city,
			       lev.venue_name AS lev_venue_name,
			       lev.start_date_time AS lev_start_date_time,
			       lev.banner_image_url AS lev_banner_image_url,
			       tv.id AS tv_id,
			       tv.name AS tv_name,
			       tv.slug AS tv_slug,
			       tv.city AS tv_city
			FROM social_posts p
			LEFT JOIN user_profiles up ON up.user_id = p.author_user_id
			LEFT JOIN shops s ON s.id = p.shop_id
			LEFT JOIN organizer_subscriptions os ON os.user_id = p.author_user_id
			LEFT JOIN social_posts rp ON rp.id = p.repost_of_post_id
			LEFT JOIN user_profiles rup ON rup.user_id = rp.author_user_id
			LEFT JOIN shops rshop ON rshop.id = p.repost_shop_id
			LEFT JOIN events rev ON rev.id = p.repost_event_id
			LEFT JOIN events lev ON lev.id = p.linked_event_id
			LEFT JOIN venues tv ON tv.id = p.tagged_venue_id
			""";

	private final NamedParameterJdbcTemplate db;
	private final SocialService socialService;

	public SocialPostService(NamedParameterJdbcTemplate db, SocialService socialService) {
		this.db = db;
		this.socialService = socialService;
	}

	/**
	 * Create payload. feeling, taggedHandles, backgroundStyle and eventId are optional composer metadata
	 * (added with the full-screen New post composer); older clients simply omit them.
	 */
	public record CreatePostRequest(
			UUID shopId,
			String caption,
			String imageUrl,
			String city,
			String postAs,
			String feeling,
			List<String> taggedHandles,
			String backgroundStyle,
			UUID eventId,
			String videoUrl,
			Integer videoDurationSec,
			String audience,
			List<UUID> audienceUserIds,
			UUID venueId) {
		/** Callers that do not send a tagged venue. */
		public CreatePostRequest(UUID shopId, String caption, String imageUrl, String city, String postAs,
				String feeling, List<String> taggedHandles, String backgroundStyle, UUID eventId,
				String videoUrl, Integer videoDurationSec, String audience, List<UUID> audienceUserIds) {
			this(shopId, caption, imageUrl, city, postAs, feeling, taggedHandles, backgroundStyle, eventId, videoUrl, videoDurationSec, audience, audienceUserIds, null);
		}
		/** Callers that do not send an audience (older clients, tests). */
		public CreatePostRequest(UUID shopId, String caption, String imageUrl, String city, String postAs,
				String feeling, List<String> taggedHandles, String backgroundStyle, UUID eventId,
				String videoUrl, Integer videoDurationSec) {
			this(shopId, caption, imageUrl, city, postAs, feeling, taggedHandles, backgroundStyle, eventId, videoUrl, videoDurationSec, null, null, null);
		}
		/** Older callers (and tests) that do not send a video. */
		public CreatePostRequest(UUID shopId, String caption, String imageUrl, String city, String postAs,
				String feeling, List<String> taggedHandles, String backgroundStyle, UUID eventId) {
			this(shopId, caption, imageUrl, city, postAs, feeling, taggedHandles, backgroundStyle, eventId, null, null);
		}
	}

	public record RepostRequest(UUID postId, UUID shopId, UUID eventId, String caption, String postAs, UUID asShopId,
			String audience, List<UUID> audienceUserIds) {
		public RepostRequest(UUID postId, UUID shopId, UUID eventId, String caption, String postAs, UUID asShopId) {
			this(postId, shopId, eventId, caption, postAs, asShopId, null, null);
		}
	}

	private PostAudienceService audienceService;

	@Autowired
	public void setAudienceService(PostAudienceService audienceService) {
		this.audienceService = audienceService;
	}

	public List<Map<String, Object>> listPosts(UUID viewerUserId, String city, UUID shopId, String role) {
		StringBuilder sql = new StringBuilder(POST_SELECT_BASE).append(" WHERE 1 = 1").append(PostAudience.FILTER);
		MapSqlParameterSource params = new MapSqlParameterSource(
				"viewerId", viewerUserId == null ? null : viewerUserId.toString());

		if (city != null && !city.isBlank()) {
			sql.append(" AND LOWER(p.city) LIKE :city");
			params.addValue("city", "%" + city.trim().toLowerCase(Locale.ROOT) + "%");
		}
		if (shopId != null) {
			sql.append(" AND p.shop_id = :shopId");
			params.addValue("shopId", shopId);
		}
		if (role != null && !role.isBlank() && !"ALL".equalsIgnoreCase(role.trim())) {
			String norm = role.trim().toUpperCase(Locale.ROOT);
			if (ShopRules.ROLE_BADGES.contains(norm)) {
				sql.append(" AND p.author_role_badge = :role");
				params.addValue("role", norm);
			}
		}
		sql.append(" ORDER BY p.created_at DESC");
		return db.query(sql.toString(), params, (rs, i) -> mapPostRow(rs));
	}

	@Transactional
	public Map<String, Object> createPost(UUID userId, String userRole, CreatePostRequest req) {
		if (req == null) {
			throw ApiException.bad("Post content is required.");
		}
		String caption = req.caption() == null ? "" : req.caption().trim();
		String imageUrl = ShopRules.cleanUrl(req.imageUrl());
		String videoUrl = PostVideoRules.cleanVideoUrl(req.videoUrl());
		Integer videoDurationSec = PostVideoRules.cleanDuration(videoUrl, req.videoDurationSec());
		if (videoUrl != null && imageUrl != null) {
			throw ApiException.bad("Add either a photo or a video, not both.");
		}
		if (caption.isEmpty() && imageUrl == null && videoUrl == null) {
			throw ApiException.bad("Add a caption, a photo or a video to publish your post.");
		}
		if (caption.length() > 1500) {
			caption = caption.substring(0, 1500);
		}
		socialService.ensureProfile(userId);

		PostAs requestedPostAs = WallAndRepostRules.parsePostAs(req.postAs());
		ResolvedIdentity identity = resolveIdentity(userId, userRole, requestedPostAs, req.shopId(), req.city());

		String feeling = PostComposerRules.cleanFeeling(req.feeling());
		String backgroundStyle = PostComposerRules.cleanBackground(req.backgroundStyle(), imageUrl != null || videoUrl != null);
		List<String> tagged = PostComposerRules.cleanTaggedHandles(req.taggedHandles());
		if (!tagged.isEmpty()) {
			// Only keep handles that belong to a real Azantix profile.
			List<String> existing = db.queryForList(
					"SELECT lower(handle) FROM user_profiles WHERE lower(handle) IN (:handles)",
					new MapSqlParameterSource("handles", tagged),
					String.class);
			for (String h : tagged) {
				if (!existing.contains(h)) {
					throw ApiException.bad("@" + h + " could not be found. Remove that tag and try again.");
				}
			}
		}
		UUID linkedEventId = null;
		String linkedEventCity = null;
		if (req.eventId() != null) {
			List<Map<String, Object>> evRows = db.queryForList(
					"SELECT id, city FROM events WHERE id = :id",
					new MapSqlParameterSource("id", req.eventId()));
			if (evRows.isEmpty()) {
				throw ApiException.bad("That event could not be found.");
			}
			linkedEventId = req.eventId();
			if (evRows.get(0).get("city") != null) linkedEventCity = String.valueOf(evRows.get(0).get("city"));
		}

		UUID taggedVenueId = null;
		String taggedVenueCity = null;
		if (req.venueId() != null) {
			List<Map<String, Object>> vRows = db.queryForList(
					"SELECT id, city FROM venues WHERE id = :id",
					new MapSqlParameterSource("id", req.venueId()));
			if (vRows.isEmpty()) {
				throw ApiException.bad("That venue could not be found.");
			}
			taggedVenueId = req.venueId();
			if (vRows.get(0).get("city") != null) taggedVenueCity = String.valueOf(vRows.get(0).get("city"));
		}

		String authorProfileCity = null;
		List<String> uCities = db.query(
				"SELECT city FROM users WHERE id = :uid",
				Map.of("uid", userId),
				(rs, i) -> rs.getString(1));
		if (!uCities.isEmpty()) authorProfileCity = uCities.get(0);

		var resolvedCity = SocialPostLocationRules.resolveCity(
				req.city(),
				taggedVenueCity,
				linkedEventCity,
				identity.city(),
				authorProfileCity);

		UUID postId = UUID.randomUUID();
		db.update("""
				INSERT INTO social_posts (
				  id, author_user_id, author_role_badge, shop_id, caption, image_url, city,
				  city_source, tagged_venue_id,
				  feeling, tagged_handles, background_style, linked_event_id,
				  video_url, video_duration_sec
				)
				VALUES (
				  :id, :authorId, :badge, :shopId, :caption, :imageUrl, :city,
				  :citySource, :taggedVenueId,
				  :feeling, :taggedHandles, :backgroundStyle, :linkedEventId,
				  :videoUrl, :videoDurationSec
				)
				""",
				new MapSqlParameterSource("id", postId)
						.addValue("authorId", userId)
						.addValue("badge", identity.roleBadge())
						.addValue("shopId", identity.shopId())
						.addValue("caption", caption)
						.addValue("imageUrl", imageUrl)
						.addValue("city", resolvedCity.city())
						.addValue("citySource", resolvedCity.source())
						.addValue("taggedVenueId", taggedVenueId)
						.addValue("feeling", feeling)
						.addValue("taggedHandles", PostComposerRules.encodeTaggedHandles(tagged))
						.addValue("backgroundStyle", backgroundStyle)
						.addValue("linkedEventId", linkedEventId)
						.addValue("videoUrl", videoUrl)
						.addValue("videoDurationSec", videoDurationSec));
		if (audienceService != null) {
			audienceService.applyOnCreate(postId, userId, req.audience(), req.audienceUserIds(), null);
		}

		return fetchSinglePost(postId, userId);
	}

	@Transactional
	public Map<String, Object> repost(UUID userId, String userRole, RepostRequest req) {
		if (req == null) {
			throw ApiException.bad("Choose a post, shop, or event to repost.");
		}
		RepostTargetKind kind = WallAndRepostRules.validateRepostTarget(req.postId(), req.shopId(), req.eventId());
		socialService.ensureProfile(userId);

		String targetCity = "";
		if (kind == RepostTargetKind.POST) {
			List<Map<String, Object>> found = db.queryForList(
					"SELECT id, city FROM social_posts WHERE id = :id",
					Map.of("id", req.postId()));
			if (found.isEmpty() || (audienceService != null && !audienceService.canView(req.postId(), userId))) {
				throw ApiException.notFound("Post not found.");
			}
			if (found.get(0).get("city") != null) {
				targetCity = String.valueOf(found.get(0).get("city"));
			}
			db.update(
					"UPDATE social_posts SET repost_count = repost_count + 1 WHERE id = :id",
					Map.of("id", req.postId()));
		} else if (kind == RepostTargetKind.SHOP) {
			List<Map<String, Object>> found = db.queryForList(
					"SELECT id, city FROM shops WHERE id = :id AND active = TRUE",
					Map.of("id", req.shopId()));
			if (found.isEmpty()) {
				throw ApiException.notFound("Shop not found.");
			}
			if (found.get(0).get("city") != null) {
				targetCity = String.valueOf(found.get(0).get("city"));
			}
		} else {
			List<Map<String, Object>> found = db.queryForList(
					"SELECT id, city FROM events WHERE id = :id",
					Map.of("id", req.eventId()));
			if (found.isEmpty()) {
				throw ApiException.notFound("Event not found.");
			}
			if (found.get(0).get("city") != null) {
				targetCity = String.valueOf(found.get(0).get("city"));
			}
		}

		PostAs requestedPostAs = WallAndRepostRules.parsePostAs(req.postAs());
		ResolvedIdentity identity = resolveIdentity(
				userId,
				userRole,
				requestedPostAs == null ? PostAs.PERSONAL : requestedPostAs,
				req.asShopId(),
				targetCity);
		String quote = WallAndRepostRules.sanitizeQuote(req.caption());

		UUID newPostId = UUID.randomUUID();
		db.update("""
				INSERT INTO social_posts (
				  id, author_user_id, author_role_badge, shop_id, caption, city,
				  repost_of_post_id, repost_shop_id, repost_event_id
				)
				VALUES (
				  :id, :authorId, :badge, :shopId, :caption, :city,
				  :repostPostId, :repostShopId, :repostEventId
				)
				""",
				new MapSqlParameterSource("id", newPostId)
						.addValue("authorId", userId)
						.addValue("badge", identity.roleBadge())
						.addValue("shopId", identity.shopId())
						.addValue("caption", quote)
						.addValue("city", identity.city())
						.addValue("repostPostId", req.postId())
						.addValue("repostShopId", req.shopId())
						.addValue("repostEventId", req.eventId()));
		if (audienceService != null) {
			audienceService.applyOnCreate(newPostId, userId, req.audience(), req.audienceUserIds(), req.postId());
		}

		return fetchSinglePost(newPostId, userId);
	}

	public Map<String, Object> getUserWall(String rawHandle, UUID viewerUserId) {
		if (rawHandle == null || rawHandle.isBlank()) {
			throw ApiException.notFound("Profile not found.");
		}
		String handle = rawHandle.trim().toLowerCase(Locale.ROOT).replaceFirst("^@", "");
		List<Map<String, Object>> users = db.queryForList("""
				SELECT u.id AS user_id, u.role AS user_role, up.handle, up.display_name, up.avatar_url
				FROM user_profiles up
				JOIN users u ON u.id = up.user_id
				WHERE LOWER(up.handle) = :handle
				LIMIT 1
				""", Map.of("handle", handle));
		if (users.isEmpty()) {
			throw ApiException.notFound("Profile not found.");
		}
		Map<String, Object> u = users.get(0);
		UUID targetUserId = (UUID) u.get("user_id");
		String targetRole = u.get("user_role") == null ? "buyer" : String.valueOf(u.get("user_role"));

		List<Map<String, Object>> wallPosts = db.query(
				POST_SELECT_BASE + " WHERE p.author_user_id = :authorId" + PostAudience.FILTER + " ORDER BY p.created_at DESC",
				new MapSqlParameterSource("authorId", targetUserId)
						.addValue("viewerId", viewerUserId == null ? null : viewerUserId.toString()),
				(rs, i) -> mapPostRow(rs));

		List<Map<String, Object>> shops = db.query("""
				SELECT s.*,
				       (SELECT COUNT(*) FROM shop_items si WHERE si.shop_id = s.id AND si.available = TRUE) AS item_count,
				       (SELECT MIN(si.price_cents) FROM shop_items si WHERE si.shop_id = s.id AND si.available = TRUE) AS min_price_cents
				FROM shops s
				WHERE s.owner_user_id = :uid AND s.active = TRUE
				ORDER BY s.created_at DESC
				""", Map.of("uid", targetUserId), (rs, i) -> mapWallShop(rs));

		List<Map<String, Object>> subRows = db.queryForList(
				"SELECT tier, status, expires_at FROM organizer_subscriptions WHERE user_id = :uid",
				Map.of("uid", targetUserId));
		OrganizerTierRules.Tier effectiveTier = OrganizerTierRules.Tier.FREE;
		if (!subRows.isEmpty()) {
			Map<String, Object> sr = subRows.get(0);
			effectiveTier = OrganizerTierRules.effectiveTier(
					(String) sr.get("tier"),
					(String) sr.get("status"),
					(OffsetDateTime) sr.get("expires_at"),
					OffsetDateTime.now());
		}

		boolean hasOrganizerRecord = Boolean.TRUE.equals(db.queryForObject(
				"SELECT EXISTS (SELECT 1 FROM organizers WHERE user_id = :uid)",
				Map.of("uid", targetUserId),
				Boolean.class));

		List<Map<String, Object>> events = db.query("""
				SELECT e.id, e.slug, e.title, e.category, e.city, e.venue_name, e.start_date_time, e.banner_image_url, e.status
				FROM events e
				JOIN organizers o ON o.id = e.organizer_id
				WHERE o.user_id = :uid AND e.status = 'published'
				ORDER BY e.start_date_time DESC

				""", Map.of("uid", targetUserId), (rs, i) -> mapWallEvent(rs));

		boolean canPostAsOrganizer = WallAndRepostRules.canPostAsOrganizer(targetRole, hasOrganizerRecord);
		Map<String, Object> res = new LinkedHashMap<>();
		res.put("handle", u.get("handle"));
		res.put("userId", targetUserId.toString());
		res.put("posts", wallPosts);
		res.put("shops", shops);
		res.put("organizerTier", effectiveTier.name());
		res.put("organizerEmblem", effectiveTier.emblem().name());
		res.put("events", events);
		res.put("roles", WallAndRepostRules.buildRolesMap(!shops.isEmpty(), canPostAsOrganizer));
		return res;
	}

	@Transactional
	public Map<String, Object> toggleLike(UUID userId, UUID postId) {
		Integer exists = db.queryForObject(
				"SELECT COUNT(*) FROM social_posts WHERE id = :id",
				Map.of("id", postId),
				Integer.class);
		if (exists == null || exists == 0) {
			throw ApiException.notFound("Post not found.");
		}
		int removed = db.update(
				"DELETE FROM social_post_likes WHERE post_id = :postId AND user_id = :userId",
				Map.of("postId", postId, "userId", userId));
		boolean liked;
		if (removed > 0) {
			liked = false;
			db.update(
					"UPDATE social_posts SET like_count = GREATEST(0, like_count - 1) WHERE id = :postId",
					Map.of("postId", postId));
		} else {
			liked = true;
			db.update(
					"INSERT INTO social_post_likes (post_id, user_id) VALUES (:postId, :userId) ON CONFLICT DO NOTHING",
					Map.of("postId", postId, "userId", userId));
			db.update(
					"UPDATE social_posts SET like_count = like_count + 1 WHERE id = :postId",
					Map.of("postId", postId));
		}
		Integer likeCount = db.queryForObject(
				"SELECT like_count FROM social_posts WHERE id = :postId",
				Map.of("postId", postId),
				Integer.class);
		return Map.of(
				"postId", postId.toString(),
				"liked", liked,
				"likeCount", likeCount == null ? 0 : likeCount);
	}

	private record ResolvedIdentity(String roleBadge, UUID shopId, String city) {}

	private ResolvedIdentity resolveIdentity(
			UUID userId, String userRole, PostAs requestedPostAs, UUID requestedShopId, String rawCity) {
		String city = rawCity == null ? "" : rawCity.trim();
		UUID effectiveShopId = requestedShopId;
		String linkedShopType = null;

		if (requestedPostAs == PostAs.PERSONAL) {
			effectiveShopId = null;
		} else if (effectiveShopId != null) {
			List<Map<String, Object>> shops = db.queryForList(
					"SELECT owner_user_id, shop_type, city FROM shops WHERE id = :id",
					Map.of("id", effectiveShopId));
			if (shops.isEmpty()) {
				throw ApiException.notFound("Linked shop not found.");
			}
			UUID ownerId = (UUID) shops.get(0).get("owner_user_id");
			if (!userId.equals(ownerId)) {
				throw ApiException.forbidden("You can only post as or link a shop that you own.");
			}
			linkedShopType = String.valueOf(shops.get(0).get("shop_type"));
			if (city.isEmpty() && shops.get(0).get("city") != null) {
				city = String.valueOf(shops.get(0).get("city"));
			}
		} else if (requestedPostAs == PostAs.SHOP) {
			List<Map<String, Object>> owned = db.queryForList("""
					SELECT id, shop_type, city FROM shops
					WHERE owner_user_id = :uid AND active = TRUE
					ORDER BY created_at ASC LIMIT 1
					""", Map.of("uid", userId));
			if (!owned.isEmpty()) {
				effectiveShopId = (UUID) owned.get(0).get("id");
				linkedShopType = String.valueOf(owned.get(0).get("shop_type"));
				if (city.isEmpty() && owned.get(0).get("city") != null) {
					city = String.valueOf(owned.get(0).get("city"));
				}
			}
		}

		boolean hasAnyShop = Boolean.TRUE.equals(db.queryForObject(
				"SELECT EXISTS (SELECT 1 FROM shops WHERE owner_user_id = :uid AND active = TRUE)",
				Map.of("uid", userId),
				Boolean.class));
		boolean hasOrganizerRecord = Boolean.TRUE.equals(db.queryForObject(
				"SELECT EXISTS (SELECT 1 FROM organizers WHERE user_id = :uid)",
				Map.of("uid", userId),
				Boolean.class));

		String roleBadge = WallAndRepostRules.resolvePostAsBadge(
				requestedPostAs, userRole, hasOrganizerRecord, linkedShopType, hasAnyShop);

		if (city.length() > 80) {
			city = city.substring(0, 80);
		}
		return new ResolvedIdentity(roleBadge, effectiveShopId, city);
	}

	private Map<String, Object> fetchSinglePost(UUID postId, UUID viewerUserId) {
		List<Map<String, Object>> rows = db.query(
				POST_SELECT_BASE + " WHERE p.id = :id" + PostAudience.FILTER,
				new MapSqlParameterSource("id", postId)
						.addValue("viewerId", viewerUserId == null ? null : viewerUserId.toString()),
				(rs, i) -> mapPostRow(rs));
		return rows.get(0);
	}

	private static Map<String, Object> mapWallShop(ResultSet rs) throws SQLException {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", rs.getObject("id", UUID.class).toString());
		m.put("ownerUserId", rs.getObject("owner_user_id", UUID.class).toString());
		m.put("slug", rs.getString("slug"));
		m.put("name", rs.getString("name"));
		m.put("shopType", rs.getString("shop_type"));
		m.put("bio", rs.getString("bio"));
		m.put("logoUrl", rs.getString("logo_url"));
		m.put("coverUrl", rs.getString("cover_url"));
		m.put("city", rs.getString("city"));
		m.put("serviceAreas", rs.getString("service_areas"));
		m.put("urgentAvailable", rs.getBoolean("urgent_available"));
		m.put("urgentMaxGuests", rs.getObject("urgent_max_guests", Integer.class));
		m.put("urgentLeadTimeHours", rs.getObject("urgent_lead_time_hours", Integer.class));
		BigDecimal avg = rs.getBigDecimal("rating_avg");
		m.put("ratingAvg", avg == null ? 0.0 : avg.doubleValue());
		m.put("ratingCount", rs.getInt("rating_count"));
		m.put("itemCount", rs.getInt("item_count"));
		m.put("minPriceCents", rs.getObject("min_price_cents", Integer.class));
		m.put("active", rs.getBoolean("active"));
		return m;
	}

	private static Map<String, Object> mapWallEvent(ResultSet rs) throws SQLException {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", rs.getObject("id", UUID.class).toString());
		m.put("slug", rs.getString("slug"));
		m.put("title", rs.getString("title"));
		m.put("category", rs.getString("category"));
		m.put("city", rs.getString("city"));
		m.put("venueName", rs.getString("venue_name"));
		m.put("startDateTime", rs.getObject("start_date_time", OffsetDateTime.class));
		m.put("bannerImageUrl", rs.getString("banner_image_url"));
		m.put("status", rs.getString("status"));
		return m;
	}

	static Map<String, Object> mapPostRow(ResultSet rs) throws SQLException {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", rs.getObject("id", UUID.class).toString());
		m.put("authorUserId", rs.getObject("author_user_id", UUID.class).toString());
		m.put("authorHandle", rs.getString("author_handle"));
		m.put("authorName", rs.getString("author_name"));
		m.put("authorAvatarUrl", rs.getString("author_avatar_url"));
		String badge = rs.getString("author_role_badge");
		m.put("authorRoleBadge", badge);
		if ("ORGANIZER".equals(badge)) {
			OrganizerTierRules.Tier effectiveTier = OrganizerTierRules.effectiveTier(
					rs.getString("organizer_sub_tier"),
					rs.getString("organizer_sub_status"),
					rs.getObject("organizer_sub_expires_at", OffsetDateTime.class),
					OffsetDateTime.now());
			m.put("organizerTier", effectiveTier.name());
			m.put("organizerEmblem", effectiveTier.emblem().name());
		} else {
			m.put("organizerTier", OrganizerTierRules.Tier.FREE.name());
			m.put("organizerEmblem", OrganizerTierRules.Emblem.NONE.name());
		}
		UUID shopId = rs.getObject("shop_id", UUID.class);
		m.put("shopId", shopId == null ? null : shopId.toString());
		m.put("shopSlug", rs.getString("shop_slug"));
		m.put("shopName", rs.getString("shop_name"));
		m.put("shopType", rs.getString("shop_type"));
		m.put("caption", rs.getString("caption"));
		try {
			String aud = rs.getString("audience");
			m.put("audience", aud == null ? PostAudience.PUBLIC : aud);
		} catch (SQLException ignored) {
			m.put("audience", PostAudience.PUBLIC);
		}
		m.put("imageUrl", rs.getString("image_url"));
		// Short video on a regular post (V77). Null for posts without a video.
		m.put("videoUrl", rs.getString("video_url"));
		int videoSeconds = rs.getInt("video_duration_sec");
		m.put("videoDurationSec", rs.wasNull() ? null : videoSeconds);
		m.put("city", rs.getString("city"));
		// Optional composer metadata (V74). Null for older posts.
		m.put("feeling", rs.getString("feeling"));
		m.put("taggedHandles", PostComposerRules.decodeTaggedHandles(rs.getString("tagged_handles")));
		m.put("backgroundStyle", rs.getString("background_style"));
		m.put("likeCount", rs.getInt("like_count"));
		m.put("likedByMe", rs.getBoolean("liked_by_me"));
		m.put("myReaction", rs.getString("my_reaction"));
		Map<String, Integer> reactionCounts = PostEngagementRules.emptyCounts();
		reactionCounts.put("HEART", rs.getInt("rc_heart"));
		reactionCounts.put("FIRE", rs.getInt("rc_fire"));
		reactionCounts.put("CLAP", rs.getInt("rc_clap"));
		reactionCounts.put("LAUGH", rs.getInt("rc_laugh"));
		reactionCounts.put("HYPE", rs.getInt("rc_hype"));
		m.put("reactionCounts", reactionCounts);
		m.put("totalReactions", PostEngagementRules.total(reactionCounts));
		m.put("commentCount", rs.getInt("comment_count"));
		m.put("repostCount", rs.getInt("repost_count"));
		m.put("createdAt", rs.getObject("created_at", OffsetDateTime.class));

		UUID rpId = rs.getObject("rp_id", UUID.class);
		if (rpId != null) {
			Map<String, Object> rp = new LinkedHashMap<>();
			rp.put("id", rpId.toString());
			rp.put("authorHandle", rs.getString("rp_author_handle"));
			rp.put("authorName", rs.getString("rp_author_name"));
			rp.put("authorAvatarUrl", rs.getString("rp_author_avatar_url"));
			rp.put("authorRoleBadge", rs.getString("rp_role_badge"));
			rp.put("caption", rs.getString("rp_caption"));
			rp.put("imageUrl", rs.getString("rp_image_url"));
			rp.put("city", rs.getString("rp_city"));
			rp.put("createdAt", rs.getObject("rp_created_at", OffsetDateTime.class));
			m.put("repostedPost", rp);
		} else {
			m.put("repostedPost", null);
		}

		UUID rshopId = rs.getObject("rshop_id", UUID.class);
		if (rshopId != null) {
			Map<String, Object> rshop = new LinkedHashMap<>();
			rshop.put("id", rshopId.toString());
			rshop.put("slug", rs.getString("rshop_slug"));
			rshop.put("name", rs.getString("rshop_name"));
			rshop.put("shopType", rs.getString("rshop_type"));
			rshop.put("city", rs.getString("rshop_city"));
			rshop.put("coverUrl", rs.getString("rshop_cover_url"));
			rshop.put("logoUrl", rs.getString("rshop_logo_url"));
			BigDecimal rAvg = rs.getBigDecimal("rshop_rating_avg");
			rshop.put("ratingAvg", rAvg == null ? 0.0 : rAvg.doubleValue());
			rshop.put("ratingCount", rs.getInt("rshop_rating_count"));
			rshop.put("urgentAvailable", rs.getBoolean("rshop_urgent_available"));
			m.put("repostedShop", rshop);
		} else {
			m.put("repostedShop", null);
		}

		UUID revId = rs.getObject("rev_id", UUID.class);
		if (revId != null) {
			Map<String, Object> rev = new LinkedHashMap<>();
			rev.put("id", revId.toString());
			rev.put("slug", rs.getString("rev_slug"));
			rev.put("title", rs.getString("rev_title"));
			rev.put("category", rs.getString("rev_category"));
			rev.put("city", rs.getString("rev_city"));
			rev.put("venueName", rs.getString("rev_venue_name"));
			rev.put("startDateTime", rs.getObject("rev_start_date_time", OffsetDateTime.class));
			rev.put("bannerImageUrl", rs.getString("rev_banner_image_url"));
			m.put("repostedEvent", rev);
		} else {
			m.put("repostedEvent", null);
		}

		UUID levId = rs.getObject("lev_id", UUID.class);
		if (levId != null) {
			Map<String, Object> lev = new LinkedHashMap<>();
			lev.put("id", levId.toString());
			lev.put("slug", rs.getString("lev_slug"));
			lev.put("title", rs.getString("lev_title"));
			lev.put("category", rs.getString("lev_category"));
			lev.put("city", rs.getString("lev_city"));
			lev.put("venueName", rs.getString("lev_venue_name"));
			lev.put("startDateTime", rs.getObject("lev_start_date_time", OffsetDateTime.class));
			lev.put("bannerImageUrl", rs.getString("lev_banner_image_url"));
			m.put("linkedEvent", lev);
		} else {
			m.put("linkedEvent", null);
		}
		try {
			m.put("citySource", rs.getString("city_source"));
			UUID tvId = rs.getObject("tv_id", UUID.class);
			if (tvId != null) {
				Map<String, Object> tv = new LinkedHashMap<>();
				tv.put("id", tvId.toString());
				tv.put("name", rs.getString("tv_name"));
				tv.put("slug", rs.getString("tv_slug"));
				tv.put("city", rs.getString("tv_city"));
				m.put("taggedVenue", tv);
			} else {
				m.put("taggedVenue", null);
			}
		} catch (SQLException ignored) {
			m.put("citySource", null);
			m.put("taggedVenue", null);
		}
		return m;
	}
}

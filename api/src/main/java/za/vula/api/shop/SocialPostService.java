package za.vula.api.shop;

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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.organizer.tier.OrganizerTierRules;
import za.vula.api.social.SocialService;

@Service
public class SocialPostService {
	private final NamedParameterJdbcTemplate db;
	private final SocialService socialService;

	public SocialPostService(NamedParameterJdbcTemplate db, SocialService socialService) {
		this.db = db;
		this.socialService = socialService;
	}

	public record CreatePostRequest(UUID shopId, String caption, String imageUrl, String city) {}

	public List<Map<String, Object>> listPosts(UUID viewerUserId, String city, UUID shopId, String role) {
		StringBuilder sql = new StringBuilder("""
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
				       ) THEN TRUE ELSE FALSE END AS liked_by_me
				FROM social_posts p
				LEFT JOIN user_profiles up ON up.user_id = p.author_user_id
				LEFT JOIN shops s ON s.id = p.shop_id
				LEFT JOIN organizer_subscriptions os ON os.user_id = p.author_user_id
				WHERE 1 = 1
				""");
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
		sql.append(" ORDER BY p.created_at DESC LIMIT 60");
		return db.query(sql.toString(), params, (rs, i) -> mapPostRow(rs));
	}

	@Transactional
	public Map<String, Object> createPost(UUID userId, String userRole, CreatePostRequest req) {
		if (req == null) {
			throw ApiException.bad("Post content is required.");
		}
		String caption = req.caption() == null ? "" : req.caption().trim();
		String imageUrl = ShopRules.cleanUrl(req.imageUrl());
		if (caption.isEmpty() && imageUrl == null) {
			throw ApiException.bad("Add a caption or a photo to publish your post.");
		}
		if (caption.length() > 1500) {
			caption = caption.substring(0, 1500);
		}
		socialService.ensureProfile(userId);

		String linkedShopType = null;
		String city = req.city() == null ? "" : req.city().trim();
		if (req.shopId() != null) {
			List<Map<String, Object>> shops = db.queryForList(
					"SELECT owner_user_id, shop_type, city FROM shops WHERE id = :id",
					Map.of("id", req.shopId()));
			if (shops.isEmpty()) {
				throw ApiException.notFound("Linked shop not found.");
			}
			UUID ownerId = (UUID) shops.get(0).get("owner_user_id");
			if (!userId.equals(ownerId)) {
				throw ApiException.forbidden("You can only link posts to a shop that you own.");
			}
			linkedShopType = String.valueOf(shops.get(0).get("shop_type"));
			if (city.isEmpty() && shops.get(0).get("city") != null) {
				city = String.valueOf(shops.get(0).get("city"));
			}
		}

		boolean hasAnyShop = Boolean.TRUE.equals(db.queryForObject(
				"SELECT EXISTS (SELECT 1 FROM shops WHERE owner_user_id = :uid AND active = TRUE)",
				Map.of("uid", userId),
				Boolean.class));
		String roleBadge = ShopRules.deriveRoleBadge(userRole, linkedShopType, hasAnyShop);
		if (city.length() > 80) {
			city = city.substring(0, 80);
		}

		UUID postId = UUID.randomUUID();
		db.update("""
				INSERT INTO social_posts (id, author_user_id, author_role_badge, shop_id, caption, image_url, city)
				VALUES (:id, :authorId, :badge, :shopId, :caption, :imageUrl, :city)
				""",
				new MapSqlParameterSource("id", postId)
						.addValue("authorId", userId)
						.addValue("badge", roleBadge)
						.addValue("shopId", req.shopId())
						.addValue("caption", caption)
						.addValue("imageUrl", imageUrl)
						.addValue("city", city));

		List<Map<String, Object>> created = db.query("""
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
				       FALSE AS liked_by_me
				FROM social_posts p
				LEFT JOIN user_profiles up ON up.user_id = p.author_user_id
				LEFT JOIN shops s ON s.id = p.shop_id
				LEFT JOIN organizer_subscriptions os ON os.user_id = p.author_user_id
				WHERE p.id = :id
				""", Map.of("id", postId), (rs, i) -> mapPostRow(rs));
		return created.get(0);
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

	static Map<String, Object> mapPostRow(ResultSet rs) throws SQLException {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", rs.getObject("id", UUID.class).toString());
		m.put("authorUserId", rs.getObject("author_user_id", UUID.class).toString());
		m.put("authorHandle", rs.getString("author_handle"));
		m.put("authorName", rs.getString("author_name"));
		m.put("authorAvatarUrl", rs.getString("author_avatar_url"));
		m.put("authorRoleBadge", rs.getString("author_role_badge"));
		OrganizerTierRules.Tier effectiveTier = OrganizerTierRules.effectiveTier(
				rs.getString("organizer_sub_tier"),
				rs.getString("organizer_sub_status"),
				rs.getObject("organizer_sub_expires_at", OffsetDateTime.class),
				OffsetDateTime.now());
		m.put("organizerTier", effectiveTier.name());
		m.put("organizerEmblem", effectiveTier.emblem().name());
		UUID shopId = rs.getObject("shop_id", UUID.class);
		m.put("shopId", shopId == null ? null : shopId.toString());
		m.put("shopSlug", rs.getString("shop_slug"));
		m.put("shopName", rs.getString("shop_name"));
		m.put("shopType", rs.getString("shop_type"));
		m.put("caption", rs.getString("caption"));
		m.put("imageUrl", rs.getString("image_url"));
		m.put("city", rs.getString("city"));
		m.put("likeCount", rs.getInt("like_count"));
		m.put("likedByMe", rs.getBoolean("liked_by_me"));
		m.put("createdAt", rs.getObject("created_at", OffsetDateTime.class));
		return m;
	}
}

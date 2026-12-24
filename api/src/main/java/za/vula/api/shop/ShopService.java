package za.vula.api.shop;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.social.SocialService;

@Service
public class ShopService {
	private static final TypeReference<List<ShopRules.ShopAddon>> ADDONS_TYPE = new TypeReference<>() {};
	private final NamedParameterJdbcTemplate db;
	private final SocialService socialService;
	private final ObjectMapper mapper = new ObjectMapper();

	public ShopService(NamedParameterJdbcTemplate db, SocialService socialService) {
		this.db = db;
		this.socialService = socialService;
	}

	public record UpsertShopRequest(
			String name,
			String slug,
			String shopType,
			String bio,
			String logoUrl,
			String coverUrl,
			String city,
			String serviceAreas,
			String whatsappOrPhone,
			Boolean active,
			Integer minGuests,
			Integer maxGuests,
			Integer leadTimeHours,
			Boolean urgentAvailable,
			Integer urgentMaxGuests,
			Integer urgentLeadTimeHours) {}

	public record UpsertItemRequest(
			String category,
			String name,
			String description,
			Integer priceCents,
			String pricingUnit,
			Integer durationMinutes,
			String photoUrl,
			List<ShopRules.ShopAddon> addons,
			Boolean available,
			Integer sortOrder) {}

	public record RateShopRequest(Integer stars, String comment, Boolean onTimeVerified) {}

	public List<Map<String, Object>> browseShops(
			String type,
			String city,
			String q,
			Integer guests,
			Integer neededWithinHours,
			boolean urgentOnly) {
		StringBuilder sql = new StringBuilder("""
				SELECT s.*,
				       up.handle AS owner_handle,
				       up.display_name AS owner_name,
				       (SELECT MIN(si.price_cents) FROM shop_items si WHERE si.shop_id = s.id AND si.available = TRUE) AS min_price_cents,
				       (SELECT COUNT(*) FROM shop_items si WHERE si.shop_id = s.id AND si.available = TRUE) AS item_count
				FROM shops s
				LEFT JOIN user_profiles up ON up.user_id = s.owner_user_id
				WHERE s.active = TRUE
				""");
		MapSqlParameterSource params = new MapSqlParameterSource();

		if (type != null && !type.isBlank() && !"ALL".equalsIgnoreCase(type.trim())) {
			sql.append(" AND s.shop_type = :type");
			params.addValue("type", ShopRules.requireShopType(type));
		}
		if (city != null && !city.isBlank()) {
			sql.append(" AND (LOWER(s.city) LIKE :city OR LOWER(s.service_areas) LIKE :city)");
			params.addValue("city", "%" + city.trim().toLowerCase(Locale.ROOT) + "%");
		}
		if (q != null && !q.isBlank()) {
			sql.append("""
					 AND (
					   LOWER(s.name) LIKE :q
					   OR LOWER(s.bio) LIKE :q
					   OR LOWER(s.city) LIKE :q
					   OR LOWER(s.service_areas) LIKE :q
					   OR EXISTS (
					     SELECT 1 FROM shop_items si
					     WHERE si.shop_id = s.id AND si.available = TRUE
					       AND (LOWER(si.name) LIKE :q OR LOWER(si.category) LIKE :q OR LOWER(si.description) LIKE :q)
					   )
					 )
					""");
			params.addValue("q", "%" + q.trim().toLowerCase(Locale.ROOT) + "%");
		}

		List<Map<String, Object>> rows = db.query(sql.toString(), params, (rs, i) -> mapShopRow(rs));

		return rows.stream()
				.filter(row -> ShopRules.matchesCateringUrgent(capacityOf(row), guests, neededWithinHours, urgentOnly))
				.peek(row -> row.put("urgentMatch", ShopRules.isUrgentMatch(capacityOf(row), guests, neededWithinHours)))
				.sorted(Comparator
						.comparing((Map<String, Object> r) -> Boolean.TRUE.equals(r.get("urgentMatch")) ? 0 : 1)
						.thenComparing((Map<String, Object> r) -> ((Number) r.get("ratingAvg")).doubleValue(), Comparator.reverseOrder())
						.thenComparing((Map<String, Object> r) -> ((Number) r.get("ratingCount")).intValue(), Comparator.reverseOrder())
						.thenComparing(r -> String.valueOf(r.get("name"))))
				.toList();
	}

	public Map<String, Object> getShopBySlug(String slug, UUID viewerUserId) {
		if (slug == null || slug.isBlank()) {
			throw ApiException.notFound("Shop not found");
		}
		List<Map<String, Object>> found = db.query("""
				SELECT s.*,
				       up.handle AS owner_handle,
				       up.display_name AS owner_name,
				       (SELECT MIN(si.price_cents) FROM shop_items si WHERE si.shop_id = s.id AND si.available = TRUE) AS min_price_cents,
				       (SELECT COUNT(*) FROM shop_items si WHERE si.shop_id = s.id AND si.available = TRUE) AS item_count
				FROM shops s
				LEFT JOIN user_profiles up ON up.user_id = s.owner_user_id
				WHERE LOWER(s.slug) = LOWER(:slug)
				""", Map.of("slug", slug.trim()), (rs, i) -> mapShopRow(rs));
		if (found.isEmpty()) {
			throw ApiException.notFound("Shop not found");
		}
		Map<String, Object> shop = found.get(0);
		UUID shopId = UUID.fromString(String.valueOf(shop.get("id")));
		UUID ownerId = UUID.fromString(String.valueOf(shop.get("ownerUserId")));
		boolean isOwner = viewerUserId != null && viewerUserId.equals(ownerId);
		if (!Boolean.TRUE.equals(shop.get("active")) && !isOwner) {
			throw ApiException.notFound("Shop not found");
		}

		List<Map<String, Object>> items = listItemsForShop(shopId, isOwner);
		List<Map<String, Object>> ratings = listRatingsForShop(shopId);
		List<Map<String, Object>> posts = db.query("""
				SELECT p.*,
				       up.handle AS author_handle,
				       up.display_name AS author_name,
				       up.avatar_url AS author_avatar_url,
				       s.slug AS shop_slug,
				       s.name AS shop_name,
				       s.shop_type AS shop_type,
				       CASE WHEN :viewerId::uuid IS NOT NULL AND EXISTS (
				         SELECT 1 FROM social_post_likes spl WHERE spl.post_id = p.id AND spl.user_id = :viewerId::uuid
				       ) THEN TRUE ELSE FALSE END AS liked_by_me
				FROM social_posts p
				LEFT JOIN user_profiles up ON up.user_id = p.author_user_id
				LEFT JOIN shops s ON s.id = p.shop_id
				WHERE p.shop_id = :shopId
				ORDER BY p.created_at DESC
				LIMIT 30
				""",
				new MapSqlParameterSource("shopId", shopId)
						.addValue("viewerId", viewerUserId == null ? null : viewerUserId.toString()),
				(rs, i) -> SocialPostService.mapPostRow(rs));

		Map<String, Object> detail = new LinkedHashMap<>();
		detail.put("shop", shop);
		detail.put("isOwner", isOwner);
		detail.put("items", items);
		detail.put("ratings", ratings);
		detail.put("posts", posts);
		return detail;
	}

	public List<Map<String, Object>> myShops(UUID userId) {
		List<Map<String, Object>> shops = db.query("""
				SELECT s.*,
				       up.handle AS owner_handle,
				       up.display_name AS owner_name,
				       (SELECT MIN(si.price_cents) FROM shop_items si WHERE si.shop_id = s.id AND si.available = TRUE) AS min_price_cents,
				       (SELECT COUNT(*) FROM shop_items si WHERE si.shop_id = s.id AND si.available = TRUE) AS item_count
				FROM shops s
				LEFT JOIN user_profiles up ON up.user_id = s.owner_user_id
				WHERE s.owner_user_id = :userId
				ORDER BY s.created_at DESC
				""", Map.of("userId", userId), (rs, i) -> mapShopRow(rs));
		for (Map<String, Object> shop : shops) {
			UUID shopId = UUID.fromString(String.valueOf(shop.get("id")));
			shop.put("items", listItemsForShop(shopId, true));
		}
		return shops;
	}

	@Transactional
	public Map<String, Object> createShop(UUID userId, UpsertShopRequest req) {
		if (req == null || req.name() == null || req.name().isBlank()) {
			throw ApiException.bad("Shop name is required.");
		}
		socialService.ensureProfile(userId);
		String name = trimMax(req.name(), 120);
		String shopType = ShopRules.requireShopType(req.shopType());
		String baseSlug = ShopRules.slugify(req.slug() != null && !req.slug().isBlank() ? req.slug() : name);
		boolean urgent = Boolean.TRUE.equals(req.urgentAvailable());
		validateCapacity(req.minGuests(), req.maxGuests(), req.leadTimeHours(), urgent, req.urgentMaxGuests(), req.urgentLeadTimeHours());

		UUID id = UUID.randomUUID();
		String slug = baseSlug;
		for (int attempt = 0; attempt < 5; attempt++) {
			String trySlug = attempt == 0 ? baseSlug : baseSlug + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 4);
			try {
				db.update("""
						INSERT INTO shops (
						  id, owner_user_id, slug, name, shop_type, bio, logo_url, cover_url,
						  city, service_areas, whatsapp_or_phone, active,
						  min_guests, max_guests, lead_time_hours,
						  urgent_available, urgent_max_guests, urgent_lead_time_hours
						) VALUES (
						  :id, :ownerId, :slug, :name, :shopType, :bio, :logoUrl, :coverUrl,
						  :city, :serviceAreas, :whatsappOrPhone, :active,
						  :minGuests, :maxGuests, :leadTimeHours,
						  :urgentAvailable, :urgentMaxGuests, :urgentLeadTimeHours
						)
						""",
						new MapSqlParameterSource("id", id)
								.addValue("ownerId", userId)
								.addValue("slug", trySlug)
								.addValue("name", name)
								.addValue("shopType", shopType)
								.addValue("bio", trimMax(req.bio(), 1200))
								.addValue("logoUrl", ShopRules.cleanUrl(req.logoUrl()))
								.addValue("coverUrl", ShopRules.cleanUrl(req.coverUrl()))
								.addValue("city", trimMax(req.city(), 80))
								.addValue("serviceAreas", trimMax(req.serviceAreas(), 500))
								.addValue("whatsappOrPhone", trimNull(req.whatsappOrPhone(), 40))
								.addValue("active", req.active() == null || req.active())
								.addValue("minGuests", req.minGuests())
								.addValue("maxGuests", req.maxGuests())
								.addValue("leadTimeHours", req.leadTimeHours())
								.addValue("urgentAvailable", urgent)
								.addValue("urgentMaxGuests", urgent ? req.urgentMaxGuests() : null)
								.addValue("urgentLeadTimeHours", urgent ? req.urgentLeadTimeHours() : null));
				slug = trySlug;
				break;
			} catch (DataIntegrityViolationException ex) {
				if (attempt == 4) {
					throw ApiException.conflict("That shop link is already taken. Try a slightly different name.");
				}
			}
		}
		return getShopById(id);
	}

	@Transactional
	public Map<String, Object> updateShop(UUID userId, boolean isAdmin, UUID shopId, UpsertShopRequest req) {
		UUID ownerId = requireShopOwnerId(shopId);
		ShopRules.assertOwner(ownerId, userId, isAdmin);
		if (req == null || req.name() == null || req.name().isBlank()) {
			throw ApiException.bad("Shop name is required.");
		}
		String shopType = ShopRules.requireShopType(req.shopType());
		boolean urgent = Boolean.TRUE.equals(req.urgentAvailable());
		validateCapacity(req.minGuests(), req.maxGuests(), req.leadTimeHours(), urgent, req.urgentMaxGuests(), req.urgentLeadTimeHours());

		db.update("""
				UPDATE shops
				SET name = :name,
				    shop_type = :shopType,
				    bio = :bio,
				    logo_url = :logoUrl,
				    cover_url = :coverUrl,
				    city = :city,
				    service_areas = :serviceAreas,
				    whatsapp_or_phone = :whatsappOrPhone,
				    active = :active,
				    min_guests = :minGuests,
				    max_guests = :maxGuests,
				    lead_time_hours = :leadTimeHours,
				    urgent_available = :urgentAvailable,
				    urgent_max_guests = :urgentMaxGuests,
				    urgent_lead_time_hours = :urgentLeadTimeHours,
				    updated_at = NOW()
				WHERE id = :id
				""",
				new MapSqlParameterSource("id", shopId)
						.addValue("name", trimMax(req.name(), 120))
						.addValue("shopType", shopType)
						.addValue("bio", trimMax(req.bio(), 1200))
						.addValue("logoUrl", ShopRules.cleanUrl(req.logoUrl()))
						.addValue("coverUrl", ShopRules.cleanUrl(req.coverUrl()))
						.addValue("city", trimMax(req.city(), 80))
						.addValue("serviceAreas", trimMax(req.serviceAreas(), 500))
						.addValue("whatsappOrPhone", trimNull(req.whatsappOrPhone(), 40))
						.addValue("active", req.active() == null || req.active())
						.addValue("minGuests", req.minGuests())
						.addValue("maxGuests", req.maxGuests())
						.addValue("leadTimeHours", req.leadTimeHours())
						.addValue("urgentAvailable", urgent)
						.addValue("urgentMaxGuests", urgent ? req.urgentMaxGuests() : null)
						.addValue("urgentLeadTimeHours", urgent ? req.urgentLeadTimeHours() : null));
		return getShopById(shopId);
	}

	@Transactional
	public Map<String, Object> addItem(UUID userId, boolean isAdmin, UUID shopId, UpsertItemRequest req) {
		UUID ownerId = requireShopOwnerId(shopId);
		ShopRules.assertOwner(ownerId, userId, isAdmin);
		validateItem(req);
		UUID itemId = UUID.randomUUID();
		String addonsJson = writeAddons(ShopRules.sanitizeAddons(req.addons()));
		db.update("""
				INSERT INTO shop_items (
				  id, shop_id, category, name, description, price_cents, pricing_unit,
				  duration_minutes, photo_url, addons_json, available, sort_order
				) VALUES (
				  :id, :shopId, :category, :name, :description, :priceCents, :pricingUnit,
				  :durationMinutes, :photoUrl, :addonsJson, :available, :sortOrder
				)
				""",
				new MapSqlParameterSource("id", itemId)
						.addValue("shopId", shopId)
						.addValue("category", req.category() == null || req.category().isBlank() ? "General" : trimMax(req.category(), 60))
						.addValue("name", trimMax(req.name(), 120))
						.addValue("description", trimMax(req.description(), 800))
						.addValue("priceCents", req.priceCents())
						.addValue("pricingUnit", ShopRules.requirePricingUnit(req.pricingUnit()))
						.addValue("durationMinutes", req.durationMinutes())
						.addValue("photoUrl", ShopRules.cleanUrl(req.photoUrl()))
						.addValue("addonsJson", addonsJson)
						.addValue("available", req.available() == null || req.available())
						.addValue("sortOrder", req.sortOrder() == null ? 0 : req.sortOrder()));
		return getItemById(itemId);
	}

	@Transactional
	public Map<String, Object> updateItem(
			UUID userId, boolean isAdmin, UUID shopId, UUID itemId, UpsertItemRequest req) {
		UUID ownerId = requireShopOwnerId(shopId);
		ShopRules.assertOwner(ownerId, userId, isAdmin);
		validateItem(req);
		String addonsJson = writeAddons(ShopRules.sanitizeAddons(req.addons()));
		int updated = db.update("""
				UPDATE shop_items
				SET category = :category,
				    name = :name,
				    description = :description,
				    price_cents = :priceCents,
				    pricing_unit = :pricingUnit,
				    duration_minutes = :durationMinutes,
				    photo_url = :photoUrl,
				    addons_json = :addonsJson,
				    available = :available,
				    sort_order = :sortOrder
				WHERE id = :itemId AND shop_id = :shopId
				""",
				new MapSqlParameterSource("itemId", itemId)
						.addValue("shopId", shopId)
						.addValue("category", req.category() == null || req.category().isBlank() ? "General" : trimMax(req.category(), 60))
						.addValue("name", trimMax(req.name(), 120))
						.addValue("description", trimMax(req.description(), 800))
						.addValue("priceCents", req.priceCents())
						.addValue("pricingUnit", ShopRules.requirePricingUnit(req.pricingUnit()))
						.addValue("durationMinutes", req.durationMinutes())
						.addValue("photoUrl", ShopRules.cleanUrl(req.photoUrl()))
						.addValue("addonsJson", addonsJson)
						.addValue("available", req.available() == null || req.available())
						.addValue("sortOrder", req.sortOrder() == null ? 0 : req.sortOrder()));
		if (updated == 0) {
			throw ApiException.notFound("Menu or service item not found.");
		}
		return getItemById(itemId);
	}

	@Transactional
	public Map<String, Object> deleteItem(UUID userId, boolean isAdmin, UUID shopId, UUID itemId) {
		UUID ownerId = requireShopOwnerId(shopId);
		ShopRules.assertOwner(ownerId, userId, isAdmin);
		int deleted = db.update(
				"DELETE FROM shop_items WHERE id = :itemId AND shop_id = :shopId",
				Map.of("itemId", itemId, "shopId", shopId));
		if (deleted == 0) {
			throw ApiException.notFound("Menu or service item not found.");
		}
		return Map.of("deleted", true, "itemId", itemId.toString());
	}

	@Transactional
	public Map<String, Object> rateShop(UUID userId, UUID shopId, RateShopRequest req) {
		UUID ownerId = requireShopOwnerId(shopId);
		ShopRules.assertNotSelfRating(ownerId, userId);
		if (req == null) {
			throw ApiException.bad("Rating is required.");
		}
		int stars = ShopRules.requireStars(req.stars());
		socialService.ensureProfile(userId);
		String comment = trimMax(req.comment(), 600);
		boolean onTime = Boolean.TRUE.equals(req.onTimeVerified());

		db.update("""
				INSERT INTO shop_ratings (id, shop_id, user_id, stars, comment, on_time_verified)
				VALUES (:id, :shopId, :userId, :stars, :comment, :onTime)
				ON CONFLICT (shop_id, user_id)
				DO UPDATE SET stars = EXCLUDED.stars,
				              comment = EXCLUDED.comment,
				              on_time_verified = EXCLUDED.on_time_verified,
				              updated_at = NOW()
				""",
				new MapSqlParameterSource("id", UUID.randomUUID())
						.addValue("shopId", shopId)
						.addValue("userId", userId)
						.addValue("stars", stars)
						.addValue("comment", comment)
						.addValue("onTime", onTime));

		List<Integer> allStars = db.queryForList(
				"SELECT stars FROM shop_ratings WHERE shop_id = :shopId",
				Map.of("shopId", shopId),
				Integer.class);
		ShopRules.RatingSummary summary = ShopRules.recalculateRating(allStars);

		db.update("""
				UPDATE shops
				SET rating_avg = :avg, rating_count = :cnt, updated_at = NOW()
				WHERE id = :shopId
				""",
				new MapSqlParameterSource("avg", summary.avg())
						.addValue("cnt", summary.count())
						.addValue("shopId", shopId));

		Map<String, Object> out = new LinkedHashMap<>();
		out.put("shopId", shopId.toString());
		out.put("ratingAvg", summary.avg());
		out.put("ratingCount", summary.count());
		out.put("ratings", listRatingsForShop(shopId));
		return out;
	}

	public UUID requireShopOwnerId(UUID shopId) {
		List<UUID> ids = db.queryForList(
				"SELECT owner_user_id FROM shops WHERE id = :id",
				Map.of("id", shopId),
				UUID.class);
		if (ids.isEmpty()) {
			throw ApiException.notFound("Shop not found.");
		}
		return ids.get(0);
	}

	private Map<String, Object> getShopById(UUID shopId) {
		List<Map<String, Object>> rows = db.query("""
				SELECT s.*,
				       up.handle AS owner_handle,
				       up.display_name AS owner_name,
				       (SELECT MIN(si.price_cents) FROM shop_items si WHERE si.shop_id = s.id AND si.available = TRUE) AS min_price_cents,
				       (SELECT COUNT(*) FROM shop_items si WHERE si.shop_id = s.id AND si.available = TRUE) AS item_count
				FROM shops s
				LEFT JOIN user_profiles up ON up.user_id = s.owner_user_id
				WHERE s.id = :id
				""", Map.of("id", shopId), (rs, i) -> mapShopRow(rs));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Shop not found.");
		}
		return rows.get(0);
	}

	private List<Map<String, Object>> listItemsForShop(UUID shopId, boolean includeUnavailable) {
		String sql = includeUnavailable
				? "SELECT * FROM shop_items WHERE shop_id = :shopId ORDER BY sort_order ASC, created_at ASC"
				: "SELECT * FROM shop_items WHERE shop_id = :shopId AND available = TRUE ORDER BY sort_order ASC, created_at ASC";
		return db.query(sql, Map.of("shopId", shopId), (rs, i) -> mapItemRow(rs));
	}

	private Map<String, Object> getItemById(UUID itemId) {
		List<Map<String, Object>> rows = db.query(
				"SELECT * FROM shop_items WHERE id = :id",
				Map.of("id", itemId),
				(rs, i) -> mapItemRow(rs));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Item not found.");
		}
		return rows.get(0);
	}

	private List<Map<String, Object>> listRatingsForShop(UUID shopId) {
		return db.query("""
				SELECT r.*, up.handle AS reviewer_handle, up.display_name AS reviewer_name, up.avatar_url AS reviewer_avatar_url
				FROM shop_ratings r
				LEFT JOIN user_profiles up ON up.user_id = r.user_id
				WHERE r.shop_id = :shopId
				ORDER BY r.updated_at DESC
				LIMIT 50
				""", Map.of("shopId", shopId), (rs, i) -> {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("id", rs.getObject("id", UUID.class).toString());
			m.put("shopId", rs.getObject("shop_id", UUID.class).toString());
			m.put("userId", rs.getObject("user_id", UUID.class).toString());
			m.put("stars", rs.getInt("stars"));
			m.put("comment", rs.getString("comment"));
			m.put("onTimeVerified", rs.getBoolean("on_time_verified"));
			m.put("reviewerHandle", rs.getString("reviewer_handle"));
			m.put("reviewerName", rs.getString("reviewer_name"));
			m.put("reviewerAvatarUrl", rs.getString("reviewer_avatar_url"));
			m.put("createdAt", rs.getObject("created_at", OffsetDateTime.class));
			m.put("updatedAt", rs.getObject("updated_at", OffsetDateTime.class));
			return m;
		});
	}

	private Map<String, Object> mapShopRow(ResultSet rs) throws SQLException {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", rs.getObject("id", UUID.class).toString());
		m.put("ownerUserId", rs.getObject("owner_user_id", UUID.class).toString());
		m.put("ownerHandle", rs.getString("owner_handle"));
		m.put("ownerName", rs.getString("owner_name"));
		m.put("slug", rs.getString("slug"));
		m.put("name", rs.getString("name"));
		m.put("shopType", rs.getString("shop_type"));
		m.put("bio", rs.getString("bio"));
		m.put("logoUrl", rs.getString("logo_url"));
		m.put("coverUrl", rs.getString("cover_url"));
		m.put("city", rs.getString("city"));
		m.put("serviceAreas", rs.getString("service_areas"));
		m.put("whatsappOrPhone", rs.getString("whatsapp_or_phone"));
		m.put("active", rs.getBoolean("active"));
		m.put("minGuests", rs.getObject("min_guests", Integer.class));
		m.put("maxGuests", rs.getObject("max_guests", Integer.class));
		m.put("leadTimeHours", rs.getObject("lead_time_hours", Integer.class));
		m.put("urgentAvailable", rs.getBoolean("urgent_available"));
		m.put("urgentMaxGuests", rs.getObject("urgent_max_guests", Integer.class));
		m.put("urgentLeadTimeHours", rs.getObject("urgent_lead_time_hours", Integer.class));
		BigDecimal ratingAvg = rs.getBigDecimal("rating_avg");
		m.put("ratingAvg", ratingAvg == null ? BigDecimal.ZERO : ratingAvg);
		m.put("ratingCount", rs.getInt("rating_count"));
		m.put("minPriceCents", rs.getObject("min_price_cents", Integer.class));
		m.put("itemCount", rs.getInt("item_count"));
		m.put("createdAt", rs.getObject("created_at", OffsetDateTime.class));
		m.put("updatedAt", rs.getObject("updated_at", OffsetDateTime.class));
		return m;
	}

	private Map<String, Object> mapItemRow(ResultSet rs) throws SQLException {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", rs.getObject("id", UUID.class).toString());
		m.put("shopId", rs.getObject("shop_id", UUID.class).toString());
		m.put("category", rs.getString("category"));
		m.put("name", rs.getString("name"));
		m.put("description", rs.getString("description"));
		m.put("priceCents", rs.getInt("price_cents"));
		m.put("pricingUnit", rs.getString("pricing_unit"));
		m.put("durationMinutes", rs.getObject("duration_minutes", Integer.class));
		m.put("photoUrl", rs.getString("photo_url"));
		m.put("addons", readAddons(rs.getString("addons_json")));
		m.put("available", rs.getBoolean("available"));
		m.put("sortOrder", rs.getInt("sort_order"));
		m.put("createdAt", rs.getObject("created_at", OffsetDateTime.class));
		return m;
	}

	private ShopRules.ShopCapacity capacityOf(Map<String, Object> row) {
		return new ShopRules.ShopCapacity(
				(Integer) row.get("minGuests"),
				(Integer) row.get("maxGuests"),
				(Integer) row.get("leadTimeHours"),
				Boolean.TRUE.equals(row.get("urgentAvailable")),
				(Integer) row.get("urgentMaxGuests"),
				(Integer) row.get("urgentLeadTimeHours"));
	}

	private void validateCapacity(
			Integer minGuests,
			Integer maxGuests,
			Integer leadTimeHours,
			boolean urgentAvailable,
			Integer urgentMaxGuests,
			Integer urgentLeadTimeHours) {
		if (minGuests != null && minGuests < 1) {
			throw ApiException.bad("Minimum guests must be at least 1.");
		}
		if (maxGuests != null && maxGuests < 1) {
			throw ApiException.bad("Maximum guests must be at least 1.");
		}
		if (minGuests != null && maxGuests != null && minGuests > maxGuests) {
			throw ApiException.bad("Minimum guests cannot exceed maximum guests.");
		}
		if (leadTimeHours != null && leadTimeHours < 1) {
			throw ApiException.bad("Lead time hours must be at least 1.");
		}
		if (urgentAvailable) {
			if (urgentMaxGuests == null || urgentMaxGuests < 1) {
				throw ApiException.bad("Specify how many guests you can cover for urgent orders.");
			}
			if (urgentLeadTimeHours == null || urgentLeadTimeHours < 1) {
				throw ApiException.bad("Specify your urgent turnaround time in hours.");
			}
		}
	}

	private void validateItem(UpsertItemRequest req) {
		if (req == null || req.name() == null || req.name().isBlank()) {
			throw ApiException.bad("Item or service name is required.");
		}
		if (req.priceCents() == null || req.priceCents() < 0) {
			throw ApiException.bad("Price must be R0 or higher.");
		}
		if (req.durationMinutes() != null && req.durationMinutes() < 1) {
			throw ApiException.bad("Duration must be at least 1 minute.");
		}
	}

	private List<ShopRules.ShopAddon> readAddons(String raw) {
		if (raw == null || raw.isBlank()) {
			return List.of();
		}
		try {
			return mapper.readValue(raw, ADDONS_TYPE);
		} catch (Exception ignored) {
			return List.of();
		}
	}

	private String writeAddons(List<ShopRules.ShopAddon> addons) {
		try {
			return mapper.writeValueAsString(addons == null ? List.of() : addons);
		} catch (Exception ex) {
			return "[]";
		}
	}

	private static String trimMax(String raw, int max) {
		if (raw == null) {
			return "";
		}
		String s = raw.trim();
		return s.length() > max ? s.substring(0, max) : s;
	}

	private static String trimNull(String raw, int max) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		String s = raw.trim();
		return s.length() > max ? s.substring(0, max) : s;
	}
}

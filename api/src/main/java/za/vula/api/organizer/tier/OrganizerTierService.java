package za.vula.api.organizer.tier;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import za.vula.api.common.ApiException;
import za.vula.api.config.VulaProperties;
import za.vula.api.organizer.tier.OrganizerTierRules.BasicMetrics;
import za.vula.api.organizer.tier.OrganizerTierRules.CategoryDemand;
import za.vula.api.organizer.tier.OrganizerTierRules.CityDemand;
import za.vula.api.organizer.tier.OrganizerTierRules.OrganizerInsightsResponse;
import za.vula.api.organizer.tier.OrganizerTierRules.PeakTimeSlot;
import za.vula.api.organizer.tier.OrganizerTierRules.SpendBand;
import za.vula.api.organizer.tier.OrganizerTierRules.Tier;
import za.vula.api.organizer.tier.OrganizerTierRules.Tier1Insights;
import za.vula.api.organizer.tier.OrganizerTierRules.Tier2Insights;
import za.vula.api.organizer.tier.OrganizerTierRules.Tier3TrendRadar;
import za.vula.api.organizer.tier.OrganizerTierRules.TrendingArea;

@Service
public class OrganizerTierService {
	private static final String[] DAYS = {
			"Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"
	};

	private final NamedParameterJdbcTemplate db;
	private final VulaProperties props;
	private final ObjectMapper mapper = new ObjectMapper();
	private final RestClient http = RestClient.create();

	public OrganizerTierService(NamedParameterJdbcTemplate db, VulaProperties props) {
		this.db = db;
		this.props = props;
	}

	public record CheckoutRequest(String tier) {}

	public record AttachPartnerShopRequest(UUID shopId) {}

	public Map<String, Object> listPlans() {
		Map<String, Object> res = new LinkedHashMap<>();
		res.put("plans", OrganizerTierRules.PLANS);
		res.put("currency", "ZAR");
		res.put("popiaNotice", OrganizerTierRules.POPIA_NOTICE);
		return res;
	}

	/** Postgres drivers may hand back timestamptz as OffsetDateTime or java.sql.Timestamp depending on version. */
	static OffsetDateTime toOffset(Object v) {
		if (v == null) {
			return null;
		}
		if (v instanceof OffsetDateTime o) {
			return o;
		}
		if (v instanceof java.sql.Timestamp t) {
			return t.toInstant().atOffset(java.time.ZoneOffset.UTC);
		}
		if (v instanceof java.time.Instant i) {
			return i.atOffset(java.time.ZoneOffset.UTC);
		}
		return null;
	}

	public Tier getEffectiveTier(UUID userId) {
		if (userId == null) {
			return Tier.FREE;
		}
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT tier, status, expires_at FROM organizer_subscriptions WHERE user_id = :uid",
				Map.of("uid", userId));
		if (rows.isEmpty()) {
			return Tier.FREE;
		}
		Map<String, Object> r = rows.get(0);
		return OrganizerTierRules.effectiveTier(
				(String) r.get("tier"),
				(String) r.get("status"),
				(OffsetDateTime) r.get("expires_at"),
				OffsetDateTime.now());
	}

	public Map<String, Object> getMyTier(UUID userId) {
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT tier, status, monthly_price_cents, paystack_plan_code, started_at, expires_at, updated_at
				FROM organizer_subscriptions
				WHERE user_id = :uid
				""", Map.of("uid", userId));

		Tier effective = Tier.FREE;
		String status = "ACTIVE";
		OffsetDateTime startedAt = null;
		OffsetDateTime expiresAt = null;
		if (!rows.isEmpty()) {
			Map<String, Object> r = rows.get(0);
			status = String.valueOf(r.get("status"));
			startedAt = toOffset(r.get("started_at"));
			expiresAt = toOffset(r.get("expires_at"));
			effective = OrganizerTierRules.effectiveTier(
					(String) r.get("tier"), status, expiresAt, OffsetDateTime.now());
		}

		Map<String, Object> entitlements = new LinkedHashMap<>();
		entitlements.put("maxPartnerShopsPerEvent", effective.maxPartnerShopsPerEvent());
		entitlements.put("unlimitedPartnerShops", effective.maxPartnerShopsPerEvent() == OrganizerTierRules.UNLIMITED_PARTNER_SHOPS);
		entitlements.put("priorityExplore", effective.priorityExplore());
		entitlements.put("featuredExplore", effective.featuredExplore());
		entitlements.put("reducedPlatformFee", effective.reducedPlatformFee());
		entitlements.put("tier1Insights", effective.isAtLeast(Tier.TIER_1));
		entitlements.put("tier2Insights", effective.isAtLeast(Tier.TIER_2));
		entitlements.put("tier3TrendRadar", effective.isAtLeast(Tier.TIER_3));
		entitlements.put("recurringStories", effective.isAtLeast(Tier.TIER_3));

		Map<String, Object> out = new LinkedHashMap<>();
		out.put("tier", effective.name());
		out.put("tierName", effective.displayName());
		out.put("emblem", effective.emblem().name());
		out.put("emblemLabel", effective.emblemLabel());
		out.put("status", effective == Tier.FREE && rows.isEmpty() ? "ACTIVE" : status);
		out.put("monthlyPriceCents", effective.monthlyPriceCents());
		out.put("priceDisplay", effective.priceDisplay());
		out.put("startedAt", startedAt);
		out.put("expiresAt", expiresAt);
		out.put("entitlements", entitlements);
		return out;
	}

	/**
	 * Initiates a Paystack subscription checkout for TIER_1, TIER_2, or TIER_3.
	 * NEVER silently activates a paid tier without verified payment/admin action.
	 */
	public Map<String, Object> initiateCheckout(UUID userId, CheckoutRequest req) {
		if (req == null || req.tier() == null || req.tier().isBlank()) {
			throw ApiException.bad("Select a paid tier (TIER_1, TIER_2, or TIER_3).");
		}
		Tier target = Tier.parsePaidTierOrNull(req.tier());
		if (target == null) {
			throw ApiException.bad("Only paid tiers (TIER_1, TIER_2, TIER_3) can start subscription checkout.");
		}

		String planCode = resolvePaystackPlanCode(target);
		boolean paystackLive = props != null && props.payments() != null && props.payments().paystackLive();

		if (!paystackLive || planCode == null || planCode.isBlank()) {
			Map<String, Object> pending = new LinkedHashMap<>();
			pending.put("status", "PENDING_BILLING_CONFIG");
			pending.put("tier", target.name());
			pending.put("tierName", target.displayName());
			pending.put("monthlyPriceCents", target.monthlyPriceCents());
			pending.put("currency", "ZAR");
			pending.put("message",
					"Paystack subscription plan billing is not yet configured in this environment. "
							+ "No charge was made and your tier was not changed.");
			return pending;
		}

		List<Map<String, Object>> users = db.queryForList(
				"SELECT email, phone FROM users WHERE id = :uid",
				Map.of("uid", userId));
		String email = "organizer-" + userId.toString().substring(0, 8) + "@azantix.co.za";
		if (!users.isEmpty()) {
			String dbEmail = (String) users.get(0).get("email");
			if (dbEmail != null && !dbEmail.isBlank()) {
				email = dbEmail.trim();
			}
		}

		String reference = "AZX-TIER-" + target.name() + "-" + UUID.randomUUID().toString().substring(0, 10).toUpperCase(Locale.ROOT);
		String callbackBase = (props.publicWeb() == null || props.publicWeb().isBlank())
				? "https://www.azantix.co.za"
				: props.publicWeb().replaceAll("/+$", "");

		Map<String, Object> payload = new HashMap<>();
		payload.put("email", email);
		payload.put("amount", target.monthlyPriceCents());
		payload.put("currency", "ZAR");
		payload.put("plan", planCode);
		payload.put("reference", reference);
		payload.put("callback_url", callbackBase + "/organizer/tiers?upgraded=" + target.name());
		payload.put("metadata", Map.of("userId", userId.toString(), "tier", target.name(), "kind", "organizer_tier"));

		try {
			String raw = http.post()
					.uri("https://api.paystack.co/transaction/initialize")
					.header("Authorization", "Bearer " + props.payments().paystackSecret())
					.contentType(MediaType.APPLICATION_JSON)
					.body(payload)
					.retrieve()
					.body(String.class);
			JsonNode data = mapper.readTree(raw).path("data");
			String authUrl = data.path("authorization_url").asText("");
			String ref = data.path("reference").asText(reference);
			if (authUrl.isBlank()) {
				throw ApiException.bad("Paystack did not return a checkout URL.");
			}
			Map<String, Object> ready = new LinkedHashMap<>();
			ready.put("status", "CHECKOUT_READY");
			ready.put("tier", target.name());
			ready.put("tierName", target.displayName());
			ready.put("monthlyPriceCents", target.monthlyPriceCents());
			ready.put("currency", "ZAR");
			ready.put("reference", ref);
			ready.put("authorizationUrl", authUrl);
			return ready;
		} catch (ApiException ex) {
			throw ex;
		} catch (Exception ex) {
			throw ApiException.bad("Could not initialise Paystack checkout right now. Please try again.");
		}
	}

	/**
	 * Returns strictly aggregated, POPIA-safe audience insights server-gated by the caller's active tier.
	 */
	public OrganizerInsightsResponse getInsights(UUID userId, String city) {
		Tier activeTier = getEffectiveTier(userId);
		String cleanCity = city == null ? "" : city.trim();
		String cityLike = cleanCity.isEmpty() ? null : "%" + cleanCity.toLowerCase(Locale.ROOT) + "%";

		UUID organizerId = findOrganizerId(userId);
		BasicMetrics basic = loadBasicMetrics(organizerId);

		Tier1Insights tier1 = activeTier.isAtLeast(Tier.TIER_1)
				? loadTier1Insights(organizerId, cityLike, activeTier)
				: null;
		Tier2Insights tier2 = activeTier.isAtLeast(Tier.TIER_2)
				? loadTier2Insights(organizerId, cityLike, basic.optInFollowers())
				: null;
		Tier3TrendRadar tier3 = activeTier.isAtLeast(Tier.TIER_3)
				? loadTier3TrendRadar(cityLike, basic.optInFollowers())
				: null;

		return OrganizerTierRules.gateInsights(activeTier, cleanCity, basic, tier1, tier2, tier3);
	}

	public List<Map<String, Object>> listPartnerShops(UUID eventId) {
		return db.query("""
				SELECT s.id, s.slug, s.name, s.shop_type, s.city, s.logo_url,
				       s.rating_avg, s.rating_count, s.urgent_available, s.urgent_max_guests,
				       s.urgent_lead_time_hours, eps.created_at AS attached_at
				FROM event_partner_shops eps
				JOIN shops s ON s.id = eps.shop_id
				WHERE eps.event_id = :eventId AND s.active = TRUE
				ORDER BY eps.created_at ASC
				""", Map.of("eventId", eventId), (rs, i) -> {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("id", rs.getObject("id", UUID.class).toString());
			m.put("slug", rs.getString("slug"));
			m.put("name", rs.getString("name"));
			m.put("shopType", rs.getString("shop_type"));
			m.put("city", rs.getString("city"));
			m.put("logoUrl", rs.getString("logo_url"));
			m.put("ratingAvg", rs.getBigDecimal("rating_avg"));
			m.put("ratingCount", rs.getInt("rating_count"));
			m.put("urgentAvailable", rs.getBoolean("urgent_available"));
			m.put("urgentMaxGuests", rs.getObject("urgent_max_guests", Integer.class));
			m.put("urgentLeadTimeHours", rs.getObject("urgent_lead_time_hours", Integer.class));
			m.put("attachedAt", rs.getObject("attached_at", OffsetDateTime.class));
			return m;
		});
	}

	@Transactional
	public Map<String, Object> attachPartnerShop(UUID userId, boolean isAdmin, UUID eventId, UUID shopId) {
		if (shopId == null) {
			throw ApiException.bad("Shop ID is required.");
		}
		verifyEventOwnership(userId, isAdmin, eventId);

		Integer shopExists = db.queryForObject(
				"SELECT COUNT(*) FROM shops WHERE id = :shopId AND active = TRUE",
				Map.of("shopId", shopId),
				Integer.class);
		if (shopExists == null || shopExists == 0) {
			throw ApiException.notFound("Shop not found or inactive.");
		}

		Integer alreadyAttached = db.queryForObject(
				"SELECT COUNT(*) FROM event_partner_shops WHERE event_id = :eventId AND shop_id = :shopId",
				Map.of("eventId", eventId, "shopId", shopId),
				Integer.class);
		if (alreadyAttached != null && alreadyAttached > 0) {
			return Map.of("eventId", eventId.toString(), "shopId", shopId.toString(), "attached", true, "shops", listPartnerShops(eventId));
		}

		Tier activeTier = isAdmin ? Tier.TIER_3 : getEffectiveTier(userId);
		Integer currentCount = db.queryForObject(
				"SELECT COUNT(*) FROM event_partner_shops WHERE event_id = :eventId",
				Map.of("eventId", eventId),
				Integer.class);
		int count = currentCount == null ? 0 : currentCount;
		if (!OrganizerTierRules.canAttachPartnerShop(activeTier, count)) {
			if (activeTier == Tier.FREE) {
				throw ApiException.forbidden(
						"Attaching partner Shops to an event requires Tier 1 (Verified Organiser) or higher.");
			}
			throw ApiException.forbidden(
					"Tier 1 allows up to 2 partner Shops per event. Upgrade to Tier 2 (Pro Organiser) for unlimited partner Shops.");
		}

		db.update("""
				INSERT INTO event_partner_shops (event_id, shop_id)
				VALUES (:eventId, :shopId)
				ON CONFLICT (event_id, shop_id) DO NOTHING
				""", Map.of("eventId", eventId, "shopId", shopId));

		return Map.of(
				"eventId", eventId.toString(),
				"shopId", shopId.toString(),
				"attached", true,
				"tier", activeTier.name(),
				"shops", listPartnerShops(eventId));
	}

	@Transactional
	public Map<String, Object> detachPartnerShop(UUID userId, boolean isAdmin, UUID eventId, UUID shopId) {
		verifyEventOwnership(userId, isAdmin, eventId);
		db.update(
				"DELETE FROM event_partner_shops WHERE event_id = :eventId AND shop_id = :shopId",
				Map.of("eventId", eventId, "shopId", shopId));
		return Map.of(
				"eventId", eventId.toString(),
				"shopId", shopId.toString(),
				"attached", false,
				"shops", listPartnerShops(eventId));
	}

	private void verifyEventOwnership(UUID userId, boolean isAdmin, UUID eventId) {
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT e.id, o.user_id AS owner_user_id
				FROM events e
				JOIN organizers o ON o.id = e.organizer_id
				WHERE e.id = :eventId
				""", Map.of("eventId", eventId));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Event not found.");
		}
		UUID ownerUserId = (UUID) rows.get(0).get("owner_user_id");
		if (!isAdmin && !userId.equals(ownerUserId)) {
			throw ApiException.forbidden("Only the event organiser can manage partner Shops on this event.");
		}
	}

	private UUID findOrganizerId(UUID userId) {
		List<UUID> ids = db.query(
				"SELECT id FROM organizers WHERE user_id = :uid",
				Map.of("uid", userId),
				(rs, i) -> rs.getObject("id", UUID.class));
		return ids.isEmpty() ? null : ids.get(0);
	}

	private BasicMetrics loadBasicMetrics(UUID organizerId) {
		if (organizerId == null) {
			return new BasicMetrics(0, 0, 0L, 0L);
		}
		Map<String, Object> ev = db.queryForMap("""
				SELECT COUNT(*) AS total_events,
				       COUNT(*) FILTER (WHERE status = 'published') AS published_events
				FROM events
				WHERE organizer_id = :oid
				""", Map.of("oid", organizerId));
		Long ticketsSold = db.queryForObject("""
				SELECT COUNT(*)
				FROM tickets t
				JOIN events e ON e.id = t.event_id
				WHERE e.organizer_id = :oid AND t.status IN ('valid', 'checked_in', 'used')
				""", Map.of("oid", organizerId), Long.class);
		Long followers = db.queryForObject(
				"SELECT COUNT(*) FROM organizer_follows WHERE organizer_id = :oid",
				Map.of("oid", organizerId),
				Long.class);
		return new BasicMetrics(
				((Number) ev.get("total_events")).intValue(),
				((Number) ev.get("published_events")).intValue(),
				ticketsSold == null ? 0L : ticketsSold,
				followers == null ? 0L : followers);
	}

	private Tier1Insights loadTier1Insights(UUID organizerId, String cityLike, Tier activeTier) {
		MapSqlParameterSource p = new MapSqlParameterSource("cityLike", cityLike);
		List<CityDemand> cities = db.query("""
				SELECT COALESCE(NULLIF(TRIM(e.city), ''), 'South Africa') AS city_name,
				       COUNT(DISTINCT ei.id) AS interest_signals,
				       COUNT(DISTINCT e.id) AS events_count,
				       (SELECT COUNT(*) FROM shops s WHERE s.active = TRUE AND LOWER(s.city) = LOWER(COALESCE(NULLIF(TRIM(e.city), ''), 'South Africa'))) AS active_shops
				FROM events e
				LEFT JOIN event_interests ei ON ei.event_id = e.id
				WHERE e.status = 'published'
				  AND (:cityLike::text IS NULL OR LOWER(e.city) LIKE :cityLike::text)
				GROUP BY COALESCE(NULLIF(TRIM(e.city), ''), 'South Africa')
				ORDER BY interest_signals DESC, events_count DESC
				LIMIT 8
				""", p, (rs, i) -> new CityDemand(
				rs.getString("city_name"),
				rs.getLong("interest_signals"),
				rs.getLong("events_count"),
				rs.getLong("active_shops")));

		long newAttendees = 0L;
		long repeatAttendees = 0L;
		if (organizerId != null) {
			Map<String, Object> att = db.queryForMap("""
					WITH buyer_counts AS (
					  SELECT o.user_id, COUNT(DISTINCT o.event_id) AS events_attended
					  FROM orders o
					  JOIN events e ON e.id = o.event_id
					  WHERE e.organizer_id = :oid AND o.status IN ('paid', 'claimed')
					  GROUP BY o.user_id
					)
					SELECT COUNT(*) FILTER (WHERE events_attended = 1) AS new_attendees,
					       COUNT(*) FILTER (WHERE events_attended > 1) AS repeat_attendees
					FROM buyer_counts
					""", Map.of("oid", organizerId));
			newAttendees = ((Number) att.get("new_attendees")).longValue();
			repeatAttendees = ((Number) att.get("repeat_attendees")).longValue();
		}
		long total = newAttendees + repeatAttendees;
		double repeatPct = total == 0 ? 0.0 : OrganizerTierRules.round1((repeatAttendees * 100.0) / total);
		return new Tier1Insights(cities, newAttendees, repeatAttendees, repeatPct, activeTier.maxPartnerShopsPerEvent());
	}

	private Tier2Insights loadTier2Insights(UUID organizerId, String cityLike, long optInFollowers) {
		MapSqlParameterSource p = new MapSqlParameterSource("cityLike", cityLike);

		List<CategoryDemand> categories = db.query("""
				SELECT COALESCE(NULLIF(TRIM(e.category), ''), 'General') AS cat_name,
				       COUNT(DISTINCT ei.id) AS interest_count,
				       COUNT(DISTINCT o.id) AS order_count
				FROM events e
				LEFT JOIN event_interests ei ON ei.event_id = e.id
				LEFT JOIN orders o ON o.event_id = e.id AND o.status IN ('paid', 'claimed')
				WHERE e.status = 'published'
				  AND (:cityLike::text IS NULL OR LOWER(e.city) LIKE :cityLike::text)
				GROUP BY COALESCE(NULLIF(TRIM(e.category), ''), 'General')
				ORDER BY (COUNT(DISTINCT ei.id) + COUNT(DISTINCT o.id) * 2) DESC
				LIMIT 6
				""", p, (rs, i) -> new CategoryDemand(
				rs.getString("cat_name"),
				rs.getLong("interest_count"),
				rs.getLong("order_count")));

		List<PeakTimeSlot> peakTimes = db.query("""
				SELECT EXTRACT(DOW FROM o.created_at AT TIME ZONE 'Africa/Johannesburg')::int AS dow,
				       EXTRACT(HOUR FROM o.created_at AT TIME ZONE 'Africa/Johannesburg')::int AS hr,
				       COUNT(*) AS order_count
				FROM orders o
				JOIN events e ON e.id = o.event_id
				WHERE o.status IN ('paid', 'claimed')
				  AND (:cityLike::text IS NULL OR LOWER(e.city) LIKE :cityLike::text)
				GROUP BY dow, hr
				ORDER BY order_count DESC
				LIMIT 6
				""", p, (rs, i) -> {
			int dow = Math.max(0, Math.min(6, rs.getInt("dow")));
			return new PeakTimeSlot(DAYS[dow], rs.getInt("hr"), rs.getLong("order_count"));
		});

		List<Map<String, Object>> bandRows = db.queryForList("""
				SELECT CASE
				         WHEN o.total < 150 THEN 'Under R150'
				         WHEN o.total < 350 THEN 'R150 – R349'
				         WHEN o.total < 700 THEN 'R350 – R699'
				         ELSE 'R700+'
				       END AS band_label,
				       COUNT(*) AS order_count
				FROM orders o
				JOIN events e ON e.id = o.event_id
				WHERE o.status IN ('paid', 'claimed')
				  AND (:cityLike::text IS NULL OR LOWER(e.city) LIKE :cityLike::text)
				GROUP BY band_label
				ORDER BY order_count DESC
				""", p);
		long totalOrders = bandRows.stream().mapToLong(r -> ((Number) r.get("order_count")).longValue()).sum();
		List<SpendBand> spendBands = new ArrayList<>();
		for (Map<String, Object> r : bandRows) {
			long cnt = ((Number) r.get("order_count")).longValue();
			double pct = totalOrders == 0 ? 0.0 : OrganizerTierRules.round1((cnt * 100.0) / totalOrders);
			spendBands.add(new SpendBand(String.valueOf(r.get("band_label")), cnt, pct));
		}

		Double avgSquad = db.queryForObject("""
				SELECT COALESCE(AVG(member_cnt), 0)
				FROM (
				  SELECT sm.squad_id, COUNT(*) AS member_cnt
				  FROM squad_members sm
				  JOIN squads sq ON sq.id = sm.squad_id
				  LEFT JOIN events e ON e.id = sq.event_id
				  WHERE (:cityLike::text IS NULL OR e.city IS NULL OR LOWER(e.city) LIKE :cityLike::text)
				  GROUP BY sm.squad_id
				) sub
				""", p, Double.class);

		return new Tier2Insights(
				categories,
				peakTimes,
				spendBands,
				OrganizerTierRules.round1(avgSquad == null ? 0.0 : avgSquad),
				optInFollowers);
	}

	private Tier3TrendRadar loadTier3TrendRadar(String cityLike, long optInFollowers) {
		MapSqlParameterSource p = new MapSqlParameterSource("cityLike", cityLike);

		List<TrendingArea> heatingAreas = db.query("""
				SELECT COALESCE(NULLIF(TRIM(e.city), ''), 'South Africa') AS city_name,
				       COALESCE(MAX(e.category), 'Live Events') AS top_cat,
				       COUNT(DISTINCT ei.id) + COUNT(DISTINCT o.id) AS recent_signals,
				       (SELECT COUNT(*) FROM shops s WHERE s.active = TRUE AND LOWER(s.city) = LOWER(COALESCE(NULLIF(TRIM(e.city), ''), 'South Africa'))) AS nearby_shops
				FROM events e
				LEFT JOIN event_interests ei ON ei.event_id = e.id AND ei.created_at >= NOW() - INTERVAL '30 days'
				LEFT JOIN orders o ON o.event_id = e.id AND o.status IN ('paid', 'claimed') AND o.created_at >= NOW() - INTERVAL '30 days'
				WHERE e.status = 'published'
				  AND (:cityLike::text IS NULL OR LOWER(e.city) LIKE :cityLike::text)
				GROUP BY COALESCE(NULLIF(TRIM(e.city), ''), 'South Africa')
				ORDER BY recent_signals DESC
				LIMIT 6
				""", p, (rs, i) -> {
			long sig = rs.getLong("recent_signals");
			double momentum = OrganizerTierRules.round1(Math.min(100.0, sig == 0 ? 12.0 : 25.0 + Math.log1p(sig) * 18.0));
			return new TrendingArea(
					rs.getString("city_name"),
					rs.getString("top_cat"),
					sig,
					momentum,
					rs.getLong("nearby_shops"));
		});

		List<CategoryDemand> risingCategories = db.query("""
				SELECT COALESCE(NULLIF(TRIM(e.category), ''), 'General') AS cat_name,
				       COUNT(DISTINCT ei.id) AS interest_count,
				       COUNT(DISTINCT o.id) AS order_count
				FROM events e
				LEFT JOIN event_interests ei ON ei.event_id = e.id AND ei.created_at >= NOW() - INTERVAL '30 days'
				LEFT JOIN orders o ON o.event_id = e.id AND o.status IN ('paid', 'claimed') AND o.created_at >= NOW() - INTERVAL '30 days'
				WHERE e.status = 'published'
				  AND (:cityLike::text IS NULL OR LOWER(e.city) LIKE :cityLike::text)
				GROUP BY COALESCE(NULLIF(TRIM(e.category), ''), 'General')
				ORDER BY (COUNT(DISTINCT ei.id) + COUNT(DISTINCT o.id) * 2) DESC
				LIMIT 5
				""", p, (rs, i) -> new CategoryDemand(
				rs.getString("cat_name"),
				rs.getLong("interest_count"),
				rs.getLong("order_count")));

		return new Tier3TrendRadar(heatingAreas, risingCategories, optInFollowers, true, true);
	}

	private String resolvePaystackPlanCode(Tier target) {
		return switch (target) {
			case TIER_1 -> System.getenv("PAYSTACK_PLAN_TIER_1");
			case TIER_2 -> System.getenv("PAYSTACK_PLAN_TIER_2");
			case TIER_3 -> System.getenv("PAYSTACK_PLAN_TIER_3");
			default -> null;
		};
	}
}

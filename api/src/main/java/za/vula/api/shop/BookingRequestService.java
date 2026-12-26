package za.vula.api.shop;

import java.sql.Date;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.service.EngagementNotificationService;
import za.vula.api.social.SocialPhasesRules;
import za.vula.api.social.SocialService;

@Service
public class BookingRequestService {
	private final NamedParameterJdbcTemplate db;
	private final SocialService social;
	private final EngagementNotificationService engagementNotifications;

	public BookingRequestService(
			NamedParameterJdbcTemplate db,
			SocialService social,
			EngagementNotificationService engagementNotifications) {
		this.db = db;
		this.social = social;
		this.engagementNotifications = engagementNotifications;
	}

	public record CreateBookingRequest(
			UUID shopId,
			UUID itemId,
			String serviceTitle,
			String requestedDate,
			String city,
			Long budgetCents,
			String notes) {}

	public record RespondBookingRequest(String status, String providerNote) {}

	@Transactional
	public Map<String, Object> create(UUID me, CreateBookingRequest req) {
		if (req == null || req.shopId() == null) {
			throw ApiException.bad("Shop is required.");
		}
		List<Map<String, Object>> shops = db.queryForList("""
				SELECT id, owner_user_id, name, slug, shop_type, city, active
				FROM shops
				WHERE id = :id
				""", Map.of("id", req.shopId()));
		if (shops.isEmpty()) {
			throw ApiException.notFound("Service or shop storefront not found.");
		}
		Map<String, Object> shop = shops.get(0);
		if (!Boolean.TRUE.equals(shop.get("active"))) {
			throw ApiException.bad("This storefront is not currently accepting requests.");
		}
		UUID providerId = (UUID) shop.get("owner_user_id");
		BookingRequestRules.requireNotSelfBooking(me, providerId);

		String resolvedTitle = req.serviceTitle();
		UUID itemId = req.itemId();
		if (itemId != null) {
			List<Map<String, Object>> items = db.queryForList(
					"SELECT id, name FROM shop_items WHERE id = :itemId AND shop_id = :shopId",
					Map.of("itemId", itemId, "shopId", req.shopId()));
			if (items.isEmpty()) {
				throw ApiException.bad("Selected service item does not belong to this storefront.");
			}
			if (resolvedTitle == null || resolvedTitle.isBlank()) {
				resolvedTitle = String.valueOf(items.get(0).get("name"));
			}
		}

		String serviceTitle = BookingRequestRules.requireServiceTitle(resolvedTitle);
		LocalDate requestedDate = BookingRequestRules.parseRequestedDate(req.requestedDate());
		String city = BookingRequestRules.cleanCity(
				(req.city() == null || req.city().isBlank()) ? (String) shop.get("city") : req.city());
		Long budgetCents = BookingRequestRules.cleanBudgetCents(req.budgetCents());
		String notes = BookingRequestRules.cleanNotes(req.notes());

		UUID id = db.queryForObject("""
				INSERT INTO service_booking_requests
				  (shop_id, item_id, requester_user_id, provider_user_id, service_title, requested_date, city, budget_cents, notes, status)
				VALUES
				  (:shopId, :itemId, :requesterId, :providerId, :serviceTitle, :requestedDate, :city, :budgetCents, :notes, 'PENDING')
				RETURNING id
				""",
				new MapSqlParameterSource()
						.addValue("shopId", req.shopId())
						.addValue("itemId", itemId)
						.addValue("requesterId", me)
						.addValue("providerId", providerId)
						.addValue("serviceTitle", serviceTitle)
						.addValue("requestedDate", requestedDate != null ? Date.valueOf(requestedDate) : null)
						.addValue("city", city)
						.addValue("budgetCents", budgetCents)
						.addValue("notes", notes),
				UUID.class);

		String shopName = String.valueOf(shop.get("name"));
		String dmBody = BookingRequestRules.formatDmSummary(shopName, serviceTitle, requestedDate, city, budgetCents, notes);
		UUID threadId = mirrorToDm(me, providerId, dmBody, false);

		String myHandle = social.ensureProfile(me);
		engagementNotifications.notifyOwner(
				providerId,
				me,
				"booking_request",
				"@" + myHandle + " requested a quote for " + serviceTitle + ".",
				"/messages/" + threadId,
				id.toString());

		Map<String, Object> created = fetchOne(id, me);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("request", created);
		out.put("threadId", threadId);
		return out;
	}

	public Map<String, Object> list(UUID me, UUID peerUserId, UUID shopId) {
		social.ensureProfile(me);
		StringBuilder sql = new StringBuilder("""
				SELECT
				  r.id,
				  r.shop_id,
				  r.item_id,
				  r.requester_user_id,
				  r.provider_user_id,
				  r.service_title,
				  r.requested_date,
				  r.city,
				  r.budget_cents,
				  r.notes,
				  r.status,
				  r.provider_note,
				  r.created_at,
				  r.updated_at,
				  s.name AS shop_name,
				  s.slug AS shop_slug,
				  s.shop_type,
				  rp.handle AS requester_handle,
				  rp.display_name AS requester_name,
				  rp.avatar_url AS requester_avatar,
				  pp.handle AS provider_handle,
				  pp.display_name AS provider_name,
				  pp.avatar_url AS provider_avatar,
				  t.id AS thread_id
				FROM service_booking_requests r
				JOIN shops s ON s.id = r.shop_id
				LEFT JOIN user_profiles rp ON rp.user_id = r.requester_user_id
				LEFT JOIN user_profiles pp ON pp.user_id = r.provider_user_id
				LEFT JOIN dm_threads t
				  ON (t.user_a_id = LEAST(r.requester_user_id, r.provider_user_id)
				  AND t.user_b_id = GREATEST(r.requester_user_id, r.provider_user_id))
				WHERE (r.requester_user_id = :me OR r.provider_user_id = :me)
				""");
		MapSqlParameterSource params = new MapSqlParameterSource("me", me);
		if (peerUserId != null) {
			sql.append(" AND (r.requester_user_id = :peer OR r.provider_user_id = :peer)");
			params.addValue("peer", peerUserId);
		}
		if (shopId != null) {
			sql.append(" AND r.shop_id = :shopId");
			params.addValue("shopId", shopId);
		}
		sql.append(" ORDER BY r.created_at DESC LIMIT 100");

		List<Map<String, Object>> all = db.query(sql.toString(), params, (rs, idx) -> mapRow(rs, me));
		List<Map<String, Object>> incoming = new ArrayList<>();
		List<Map<String, Object>> outgoing = new ArrayList<>();
		int pendingIncoming = 0;
		for (Map<String, Object> row : all) {
			if ("INCOMING".equals(row.get("direction"))) {
				incoming.add(row);
				if (BookingRequestRules.STATUS_PENDING.equals(row.get("status"))) {
					pendingIncoming++;
				}
			} else {
				outgoing.add(row);
			}
		}

		Map<String, Object> out = new LinkedHashMap<>();
		out.put("incoming", incoming);
		out.put("outgoing", outgoing);
		out.put("requests", all);
		out.put("pendingIncomingCount", pendingIncoming);
		return out;
	}

	@Transactional
	public Map<String, Object> respond(UUID me, UUID requestId, RespondBookingRequest req) {
		if (req == null) {
			throw ApiException.bad("Response payload is required.");
		}
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT id, requester_user_id, provider_user_id, service_title, status, provider_note
				FROM service_booking_requests
				WHERE id = :id
				""", Map.of("id", requestId));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Booking request not found.");
		}
		Map<String, Object> row = rows.get(0);
		UUID requesterId = (UUID) row.get("requester_user_id");
		UUID providerId = (UUID) row.get("provider_user_id");
		String currentStatus = (String) row.get("status");
		String serviceTitle = (String) row.get("service_title");

		String targetStatus = BookingRequestRules.validateRespondTransition(
				me, requesterId, providerId, currentStatus, req.status());
		String providerNote = me.equals(providerId)
				? BookingRequestRules.cleanProviderNote(req.providerNote())
				: String.valueOf(row.getOrDefault("provider_note", ""));

		db.update("""
				UPDATE service_booking_requests
				SET status = :status,
				    provider_note = :note,
				    updated_at = NOW()
				WHERE id = :id
				""",
				new MapSqlParameterSource()
						.addValue("id", requestId)
						.addValue("status", targetStatus)
						.addValue("note", providerNote));

		UUID otherParty = me.equals(providerId) ? requesterId : providerId;
		String dmBody = BookingRequestRules.formatDmStatusUpdate(
				targetStatus, serviceTitle, me.equals(providerId) ? providerNote : "");
		UUID threadId = mirrorToDm(me, otherParty, dmBody, me.equals(providerId));

		String myHandle = social.ensureProfile(me);
		String notifVerb = switch (targetStatus) {
			case BookingRequestRules.STATUS_ACCEPTED -> "accepted your quote request for ";
			case BookingRequestRules.STATUS_DECLINED -> "declined your quote request for ";
			default -> "cancelled their quote request for ";
		};
		engagementNotifications.notifyOwner(
				otherParty,
				me,
				"booking_request_" + targetStatus.toLowerCase(),
				"@" + myHandle + " " + notifVerb + serviceTitle + ".",
				"/messages/" + threadId,
				requestId + ":" + targetStatus);

		Map<String, Object> updated = fetchOne(requestId, me);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("request", updated);
		out.put("threadId", threadId);
		return out;
	}

	private UUID mirrorToDm(UUID senderId, UUID recipientId, String body, boolean promoteToActive) {
		social.ensureProfile(senderId);
		social.ensureProfile(recipientId);
		UUID[] pair = SocialPhasesRules.orderedPair(senderId, recipientId);
		List<Map<String, Object>> existing = db.queryForList(
				"SELECT id, status FROM dm_threads WHERE user_a_id = :a AND user_b_id = :b",
				Map.of("a", pair[0], "b", pair[1]));

		UUID threadId;
		if (!existing.isEmpty()) {
			threadId = (UUID) existing.get(0).get("id");
			String curStatus = (String) existing.get(0).get("status");
			if (promoteToActive && !SocialPhasesRules.THREAD_ACTIVE.equals(curStatus)) {
				db.update("UPDATE dm_threads SET status = 'ACTIVE', updated_at = NOW() WHERE id = :id",
						Map.of("id", threadId));
			} else if (SocialPhasesRules.THREAD_DECLINED.equals(curStatus)) {
				db.update("UPDATE dm_threads SET status = 'REQUEST', initiator_id = :me, updated_at = NOW() WHERE id = :id",
						Map.of("id", threadId, "me", senderId));
			}
		} else {
			String initial = promoteToActive ? SocialPhasesRules.THREAD_ACTIVE : SocialPhasesRules.THREAD_REQUEST;
			threadId = db.queryForObject("""
					INSERT INTO dm_threads (user_a_id, user_b_id, status, initiator_id)
					VALUES (:a, :b, :status, :me)
					RETURNING id
					""",
					new MapSqlParameterSource("a", pair[0])
							.addValue("b", pair[1])
							.addValue("status", initial)
							.addValue("me", senderId),
					UUID.class);
		}

		db.update("""
				INSERT INTO dm_messages (thread_id, sender_id, body)
				VALUES (:tid, :me, :body)
				""",
				new MapSqlParameterSource("tid", threadId)
						.addValue("me", senderId)
						.addValue("body", body));
		db.update("UPDATE dm_threads SET updated_at = NOW() WHERE id = :id", Map.of("id", threadId));
		return threadId;
	}

	private Map<String, Object> fetchOne(UUID id, UUID me) {
		List<Map<String, Object>> rows = db.query("""
				SELECT
				  r.id,
				  r.shop_id,
				  r.item_id,
				  r.requester_user_id,
				  r.provider_user_id,
				  r.service_title,
				  r.requested_date,
				  r.city,
				  r.budget_cents,
				  r.notes,
				  r.status,
				  r.provider_note,
				  r.created_at,
				  r.updated_at,
				  s.name AS shop_name,
				  s.slug AS shop_slug,
				  s.shop_type,
				  rp.handle AS requester_handle,
				  rp.display_name AS requester_name,
				  rp.avatar_url AS requester_avatar,
				  pp.handle AS provider_handle,
				  pp.display_name AS provider_name,
				  pp.avatar_url AS provider_avatar,
				  t.id AS thread_id
				FROM service_booking_requests r
				JOIN shops s ON s.id = r.shop_id
				LEFT JOIN user_profiles rp ON rp.user_id = r.requester_user_id
				LEFT JOIN user_profiles pp ON pp.user_id = r.provider_user_id
				LEFT JOIN dm_threads t
				  ON (t.user_a_id = LEAST(r.requester_user_id, r.provider_user_id)
				  AND t.user_b_id = GREATEST(r.requester_user_id, r.provider_user_id))
				WHERE r.id = :id
				""", Map.of("id", id), (rs, idx) -> mapRow(rs, me));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Booking request not found.");
		}
		return rows.get(0);
	}

	private static Map<String, Object> mapRow(java.sql.ResultSet rs, UUID me) throws java.sql.SQLException {
		UUID requesterId = rs.getObject("requester_user_id", UUID.class);
		UUID providerId = rs.getObject("provider_user_id", UUID.class);
		Date reqDate = rs.getDate("requested_date");
		Object budgetObj = rs.getObject("budget_cents");
		Long budgetCents = budgetObj == null ? null : ((Number) budgetObj).longValue();

		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", rs.getObject("id", UUID.class));
		m.put("shopId", rs.getObject("shop_id", UUID.class));
		m.put("shopName", rs.getString("shop_name"));
		m.put("shopSlug", rs.getString("shop_slug"));
		m.put("shopType", rs.getString("shop_type"));
		m.put("itemId", rs.getObject("item_id", UUID.class));
		m.put("requesterUserId", requesterId);
		m.put("requesterHandle", rs.getString("requester_handle"));
		m.put("requesterName", rs.getString("requester_name"));
		m.put("requesterAvatar", rs.getString("requester_avatar"));
		m.put("providerUserId", providerId);
		m.put("providerHandle", rs.getString("provider_handle"));
		m.put("providerName", rs.getString("provider_name"));
		m.put("providerAvatar", rs.getString("provider_avatar"));
		m.put("direction", me.equals(providerId) ? "INCOMING" : "OUTGOING");
		m.put("serviceTitle", rs.getString("service_title"));
		m.put("requestedDate", reqDate != null ? reqDate.toLocalDate().toString() : null);
		m.put("city", rs.getString("city"));
		m.put("budgetCents", budgetCents);
		m.put("notes", rs.getString("notes"));
		m.put("status", rs.getString("status"));
		m.put("providerNote", rs.getString("provider_note"));
		m.put("threadId", rs.getObject("thread_id", UUID.class));
		m.put("createdAt", rs.getObject("created_at", OffsetDateTime.class));
		m.put("updatedAt", rs.getObject("updated_at", OffsetDateTime.class));
		return m;
	}
}

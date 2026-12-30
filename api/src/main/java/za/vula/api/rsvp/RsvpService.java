package za.vula.api.rsvp;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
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
public class RsvpService {
	private final NamedParameterJdbcTemplate db;
	/** Ratings for public gatherings / churches (V84). */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	private za.vula.api.ratings.EventRatingService ratings;
	private final SocialService social;
	private final EngagementNotificationService notifications;

	public RsvpService(
			NamedParameterJdbcTemplate db,
			SocialService social,
			EngagementNotificationService notifications) {
		this.db = db;
		this.social = social;
		this.notifications = notifications;
	}

	public record TableSpec(String name, Integer capacity, Boolean offThemeGroup) {}

	public record CreateRsvpRequest(
			String kind,
			UUID shopId,
			String title,
			String description,
			String posterUrl,
			String venueName,
			String city,
			String eventDate,
			String themeLabel,
			String visibility,
			List<TableSpec> initialTables,
			Integer tableCount,
			Integer seatsPerTable,
			Integer maxCapacity,
			String seatingMode,
			String sector,
			String subCategory,
			String serviceSchedule,
			Double latitude,
			Double longitude,
			String mapsUrl) {
		/** Callers from the sectors release create a gathering without a GPS pin. */
		public CreateRsvpRequest(
				String kind, UUID shopId, String title, String description, String posterUrl, String venueName,
				String city, String eventDate, String themeLabel, String visibility, List<TableSpec> initialTables,
				Integer tableCount, Integer seatsPerTable, Integer maxCapacity, String seatingMode,
				String sector, String subCategory, String serviceSchedule) {
			this(kind, shopId, title, description, posterUrl, venueName, city, eventDate, themeLabel, visibility,
					initialTables, tableCount, seatsPerTable, maxCapacity, seatingMode, sector, subCategory, serviceSchedule,
					null, null, null);
		}

		/** Older callers (before sectors) create a gathering without a sector choice. */
		public CreateRsvpRequest(
				String kind,
				UUID shopId,
				String title,
				String description,
				String posterUrl,
				String venueName,
				String city,
				String eventDate,
				String themeLabel,
				String visibility,
				List<TableSpec> initialTables,
				Integer tableCount,
				Integer seatsPerTable,
				Integer maxCapacity,
				String seatingMode) {
			this(kind, shopId, title, description, posterUrl, venueName, city, eventDate, themeLabel, visibility,
					initialTables, tableCount, seatsPerTable, maxCapacity, seatingMode, null, null, null);
		}
	}

	public record RespondRsvpRequest(
			String rsvpStatus,
			Boolean complyingWithTheme,
			Integer partySize,
			String reservationTime,
			String note,
			UUID requestedTableId,
			String inviteCode,
			Boolean showNameToGuests) {}

	public record TableRequestBody(UUID tableId, String note, String inviteCode) {}

	public record GuestDecisionRequest(String action, UUID tableId) {}

	public record InviteFriendsRequest(List<String> handles) {}

	public record AddTableRequest(String name, Integer capacity, Boolean offThemeGroup) {}

	@Transactional
	public Map<String, Object> create(UUID me, CreateRsvpRequest req) {
		if (req == null) {
			throw ApiException.bad("Request body is required.");
		}
		social.ensureProfile(me);

		String kind = RsvpRules.normalizeKind(req.kind());
		String visibility = RsvpRules.normalizeVisibility(req.visibility(), kind);
		String title = RsvpRules.requireTitle(req.title());
		String description = RsvpRules.cleanDescription(req.description());
		String posterUrl = RsvpRules.cleanPosterUrl(req.posterUrl());
		String venueName = RsvpRules.cleanVenue(req.venueName());
		String city = RsvpRules.cleanCity(req.city());
		OffsetDateTime eventDate = RsvpRules.parseEventDate(req.eventDate());
		String themeLabel = RsvpRules.cleanThemeLabel(req.themeLabel());
		Integer maxCapacity = RsvpRules.cleanMaxCapacity(req.maxCapacity());
		String seatingMode = RsvpRules.normalizeSeatingMode(req.seatingMode());
		String sector = za.vula.api.shop.SectorRules.cleanSector(req.sector());
		String subCategory = za.vula.api.shop.SectorRules.cleanSubCategory(sector, req.subCategory());
		String serviceSchedule = req.serviceSchedule() == null || req.serviceSchedule().isBlank()
				? null
				: req.serviceSchedule().trim().substring(0, Math.min(120, req.serviceSchedule().trim().length()));
		var pin = za.vula.api.common.MapsLocationRules.check(req.latitude(), req.longitude(), req.mapsUrl());
		boolean pinGiven = !pin.isEmpty();

		UUID shopId = req.shopId();
		if (shopId != null) {
			List<Map<String, Object>> shops = db.queryForList(
					"SELECT id, owner_user_id, name, city, cover_url FROM shops WHERE id = :id",
					Map.of("id", shopId));
			if (shops.isEmpty()) {
				throw ApiException.notFound("Shop not found.");
			}
			UUID ownerId = (UUID) shops.get(0).get("owner_user_id");
			if (!me.equals(ownerId)) {
				throw ApiException.forbidden("Only the shop owner can enable table reservations for this shop.");
			}
			if (venueName.isEmpty() && shops.get(0).get("name") != null) {
				venueName = RsvpRules.cleanVenue(String.valueOf(shops.get(0).get("name")));
			}
			if (city.isEmpty() && shops.get(0).get("city") != null) {
				city = RsvpRules.cleanCity(String.valueOf(shops.get(0).get("city")));
			}
			if (posterUrl == null && shops.get(0).get("cover_url") != null) {
				String cover = String.valueOf(shops.get(0).get("cover_url"));
				if (cover.startsWith("https://") || cover.startsWith("http://") || cover.startsWith("/api/v1/media/")) {
					posterUrl = cover;
				}
			}

			// If this shop already has a restaurant reservation setup, update it idempotently
			List<Map<String, Object>> existing = db.queryForList(
					"SELECT id, slug, invite_code FROM rsvp_gatherings WHERE shop_id = :sid ORDER BY created_at DESC LIMIT 1",
					Map.of("sid", shopId));
			if (!existing.isEmpty() && RsvpRules.KIND_RESTAURANT.equals(kind)) {
				UUID existingId = (UUID) existing.get(0).get("id");
				String existingSlug = String.valueOf(existing.get(0).get("slug"));
				db.update("""
						UPDATE rsvp_gatherings
						SET title = :title,
						    description = :desc,
						    poster_url = COALESCE(:poster, poster_url),
						    venue_name = :venue,
						    city = :city,
						    theme_label = :theme,
						    visibility = :vis,
						    max_capacity = COALESCE(:maxCap, max_capacity),
						    seating_mode = :seating,
						    latitude = CASE WHEN :pinGiven THEN :latitude ELSE latitude END,
						    longitude = CASE WHEN :pinGiven THEN :longitude ELSE longitude END,
						    maps_url = CASE WHEN :pinGiven THEN :mapsUrl ELSE maps_url END,
						    updated_at = NOW()
						WHERE id = :id
						""",
						new MapSqlParameterSource("id", existingId)
								.addValue("title", title)
								.addValue("desc", description)
								.addValue("poster", posterUrl)
								.addValue("venue", venueName)
								.addValue("city", city)
								.addValue("theme", themeLabel)
								.addValue("vis", visibility)
								.addValue("maxCap", maxCapacity)
								.addValue("seating", seatingMode)
								.addValue("pinGiven", pinGiven)
								.addValue("latitude", pin.latitude())
								.addValue("longitude", pin.longitude())
								.addValue("mapsUrl", pin.mapsUrl()));
				insertInitialTables(existingId, req.initialTables(), req.tableCount(), req.seatsPerTable());
				return getBySlug(existingSlug, null, me);
			}
		}

		String slug = RsvpRules.buildSlug(title);
		String inviteCode = RsvpRules.generateInviteCode();

		UUID gatheringId = db.queryForObject("""
				INSERT INTO rsvp_gatherings (
				  slug, host_user_id, shop_id, kind, title, description, poster_url,
				  venue_name, city, event_date, theme_label, visibility, invite_code,
				  max_capacity, seating_mode,
				  sector, sub_category, service_schedule,
				  latitude, longitude, maps_url
				) VALUES (
				  :slug, :host, :shopId, :kind, :title, :desc, :poster,
				  :venue, :city, :eventDate, :theme, :vis, :code,
				  :maxCap, :seating,
				  :sector, :subCategory, :serviceSchedule,
				  :latitude, :longitude, :mapsUrl
				)
				RETURNING id
				""",
				new MapSqlParameterSource("slug", slug)
						.addValue("host", me)
						.addValue("shopId", shopId)
						.addValue("kind", kind)
						.addValue("title", title)
						.addValue("desc", description)
						.addValue("poster", posterUrl)
						.addValue("venue", venueName)
						.addValue("city", city)
						.addValue("eventDate", eventDate)
						.addValue("theme", themeLabel)
						.addValue("vis", visibility)
						.addValue("code", inviteCode)
						.addValue("maxCap", maxCapacity)
						.addValue("seating", seatingMode)
						.addValue("sector", sector != null ? sector : (RsvpRules.KIND_RESTAURANT.equals(kind) ? "restaurants" : null))
						.addValue("subCategory", subCategory)
						.addValue("serviceSchedule", serviceSchedule)
						.addValue("latitude", pin.latitude())
						.addValue("longitude", pin.longitude())
						.addValue("mapsUrl", pin.mapsUrl()),
				UUID.class);

		insertInitialTables(gatheringId, req.initialTables(), req.tableCount(), req.seatsPerTable());
		return getBySlug(slug, inviteCode, me);
	}

	private void insertInitialTables(UUID gatheringId, List<TableSpec> specs, Integer tableCount, Integer seatsPerTable) {
		Integer maxOrder = db.queryForObject(
				"SELECT COALESCE(MAX(sort_order), -1) FROM rsvp_tables WHERE gathering_id = :gid",
				Map.of("gid", gatheringId),
				Integer.class);
		int order = (maxOrder == null ? -1 : maxOrder) + 1;

		if (specs != null && !specs.isEmpty()) {
			if (specs.size() > RsvpRules.MAX_TABLES_CREATE) {
				throw ApiException.bad("You can add at most " + RsvpRules.MAX_TABLES_CREATE + " tables at once.");
			}
			for (TableSpec spec : specs) {
				if (spec == null || spec.name() == null || spec.name().isBlank()) continue;
				String name = RsvpRules.requireTableName(spec.name());
				int cap = RsvpRules.cleanCapacity(spec.capacity());
				boolean offTheme = Boolean.TRUE.equals(spec.offThemeGroup());
				db.update("""
						INSERT INTO rsvp_tables (gathering_id, name, capacity, off_theme_group, sort_order)
						VALUES (:gid, :name, :cap, :offTheme, :ord)
						""",
						new MapSqlParameterSource("gid", gatheringId)
								.addValue("name", name)
								.addValue("cap", cap)
								.addValue("offTheme", offTheme)
								.addValue("ord", order++));
			}
			return;
		}

		if (tableCount != null && tableCount > 0) {
			if (tableCount > RsvpRules.MAX_TABLES_CREATE) {
				throw ApiException.bad("You can create at most " + RsvpRules.MAX_TABLES_CREATE + " tables at once.");
			}
			int cap = RsvpRules.cleanCapacity(seatsPerTable);
			for (int i = 1; i <= tableCount; i++) {
				db.update("""
						INSERT INTO rsvp_tables (gathering_id, name, capacity, off_theme_group, sort_order)
						VALUES (:gid, :name, :cap, FALSE, :ord)
						""",
						new MapSqlParameterSource("gid", gatheringId)
								.addValue("name", "Table " + i)
								.addValue("cap", cap)
								.addValue("ord", order++));
			}
		}
	}

	public Map<String, Object> mine(UUID me) {
		social.ensureProfile(me);
		List<Map<String, Object>> hosted = db.queryForList("""
				SELECT
				  g.*,
				  s.slug AS shop_slug,
				  s.name AS shop_name,
				  s.is_verified AS shop_is_verified,
				  (SELECT COUNT(*) FROM rsvp_tables t WHERE t.gathering_id = g.id) AS table_count,
				  (SELECT COALESCE(SUM(gu.party_size), 0) FROM rsvp_guests gu WHERE gu.gathering_id = g.id AND gu.rsvp_status = 'GOING') AS going_count,
				  (SELECT COUNT(*) FROM rsvp_guests gu WHERE gu.gathering_id = g.id AND gu.request_status = 'PENDING') AS pending_requests_count,
				  (SELECT COUNT(*) FROM rsvp_guests gu WHERE gu.gathering_id = g.id AND gu.complying_with_theme = FALSE AND gu.rsvp_status <> 'DECLINED') AS off_theme_count
				FROM rsvp_gatherings g
				LEFT JOIN shops s ON s.id = g.shop_id
				WHERE g.host_user_id = :me
				ORDER BY g.created_at DESC
				LIMIT 50
				""", Map.of("me", me));

		List<Map<String, Object>> invited = db.queryForList("""
				SELECT
				  g.*,
				  s.slug AS shop_slug,
				  s.name AS shop_name,
				  s.is_verified AS shop_is_verified,
				  gu.rsvp_status AS my_rsvp_status,
				  gu.complying_with_theme AS my_complying_with_theme,
				  gu.request_status AS my_request_status,
				  gu.party_size AS my_party_size,
				  gu.reservation_time AS my_reservation_time,
				  t.name AS my_table_name,
				  hp.handle AS host_handle,
				  hp.display_name AS host_name
				FROM rsvp_guests gu
				JOIN rsvp_gatherings g ON g.id = gu.gathering_id
				LEFT JOIN shops s ON s.id = g.shop_id
				LEFT JOIN rsvp_tables t ON t.id = gu.table_id
				LEFT JOIN user_profiles hp ON hp.user_id = g.host_user_id
				WHERE gu.user_id = :me AND g.host_user_id <> :me
				ORDER BY gu.updated_at DESC
				LIMIT 50
				""", Map.of("me", me));

		List<Map<String, Object>> hostedOut = new ArrayList<>();
		for (Map<String, Object> r : hosted) {
			Map<String, Object> item = mapGatheringSummary(r, true);
			item.put("tableCount", num(r.get("table_count")));
			item.put("goingCount", num(r.get("going_count")));
			item.put("pendingRequestsCount", num(r.get("pending_requests_count")));
			item.put("offThemeCount", num(r.get("off_theme_count")));
			hostedOut.add(item);
		}

		List<Map<String, Object>> invitedOut = new ArrayList<>();
		for (Map<String, Object> r : invited) {
			Map<String, Object> item = mapGatheringSummary(r, true);
			item.put("myRsvpStatus", r.get("my_rsvp_status"));
			item.put("myComplyingWithTheme", r.get("my_complying_with_theme"));
			item.put("myRequestStatus", r.get("my_request_status"));
			item.put("myPartySize", num(r.get("my_party_size")));
			item.put("myReservationTime", r.get("my_reservation_time"));
			item.put("myTableName", r.get("my_table_name"));
			item.put("hostHandle", r.get("host_handle"));
			item.put("hostName", r.get("host_name"));
			invitedOut.add(item);
		}

		applyGatheringRatings(hostedOut);
		applyGatheringRatings(invitedOut);
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("hosted", hostedOut);
		out.put("invited", invitedOut);
		return out;
	}

	public Map<String, Object> byShop(UUID shopId, UUID viewerId) {
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT slug, invite_code FROM rsvp_gatherings WHERE shop_id = :sid ORDER BY created_at DESC LIMIT 1",
				Map.of("sid", shopId));
		if (rows.isEmpty()) {
			Map<String, Object> empty = new LinkedHashMap<>();
			empty.put("enabled", false);
			return empty;
		}
		String slug = String.valueOf(rows.get(0).get("slug"));
		String code = String.valueOf(rows.get(0).get("invite_code"));
		Map<String, Object> detail = getBySlug(slug, code, viewerId);
		detail.put("enabled", true);
		return detail;
	}

	public Map<String, Object> getBySlug(String slug, String code, UUID viewerId) {
		if (slug == null || slug.isBlank()) {
			throw ApiException.notFound("Gathering not found.");
		}
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT
				  g.*,
				  s.slug AS shop_slug,
				  s.name AS shop_name,
				  s.is_verified AS shop_is_verified,
				  hp.handle AS host_handle,
				  hp.display_name AS host_name,
				  hp.avatar_url AS host_avatar
				FROM rsvp_gatherings g
				LEFT JOIN shops s ON s.id = g.shop_id
				LEFT JOIN user_profiles hp ON hp.user_id = g.host_user_id
				WHERE g.slug = :slug
				""", Map.of("slug", slug.trim()));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Gathering not found.");
		}
		Map<String, Object> gRow = rows.get(0);
		UUID gatheringId = (UUID) gRow.get("id");
		UUID hostUserId = (UUID) gRow.get("host_user_id");
		String visibility = String.valueOf(gRow.get("visibility"));
		String inviteCode = String.valueOf(gRow.get("invite_code"));

		boolean viewerIsGuest = false;
		if (viewerId != null) {
			Integer cnt = db.queryForObject(
					"SELECT COUNT(*) FROM rsvp_guests WHERE gathering_id = :gid AND user_id = :uid",
					Map.of("gid", gatheringId, "uid", viewerId),
					Integer.class);
			viewerIsGuest = cnt != null && cnt > 0;
		}

		if (!RsvpRules.canViewGathering(visibility, hostUserId, inviteCode, viewerId, viewerIsGuest, code)) {
			throw ApiException.forbidden("This gathering is invite-only. Ask the host for the invite link.");
		}

		boolean isHost = viewerId != null && viewerId.equals(hostUserId);
		Set<UUID> friendIds = loadFriendIds(viewerId);

		List<Map<String, Object>> tableRows = db.queryForList("""
				SELECT id, gathering_id, name, capacity, off_theme_group, sort_order, created_at
				FROM rsvp_tables
				WHERE gathering_id = :gid
				ORDER BY off_theme_group ASC, sort_order ASC, created_at ASC
				""", Map.of("gid", gatheringId));

		List<Map<String, Object>> guestRows = db.queryForList("""
				SELECT
				  gu.*,
				  p.display_name AS profile_name,
				  p.handle AS profile_handle,
				  p.avatar_url AS profile_avatar,
				  t.name AS table_name,
				  rt.name AS requested_table_name
				FROM rsvp_guests gu
				LEFT JOIN user_profiles p ON p.user_id = gu.user_id
				LEFT JOIN rsvp_tables t ON t.id = gu.table_id
				LEFT JOIN rsvp_tables rt ON rt.id = gu.requested_table_id
				WHERE gu.gathering_id = :gid
				ORDER BY gu.updated_at DESC, gu.created_at DESC
				""", Map.of("gid", gatheringId));

		Map<UUID, List<Map<String, Object>>> seatedByTable = new LinkedHashMap<>();
		for (Map<String, Object> t : tableRows) {
			seatedByTable.put((UUID) t.get("id"), new ArrayList<>());
		}

		List<Map<String, Object>> mappedGuests = new ArrayList<>();
		List<Map<String, Object>> pendingRequests = new ArrayList<>();
		Map<String, Object> myGuest = null;

		int goingCount = 0;
		int maybeCount = 0;
		int declinedCount = 0;
		int invitedCount = 0;
		int waitlistCount = 0;
		int complyingCount = 0;
		int offThemeCount = 0;

		for (Map<String, Object> gr : guestRows) {
			UUID uid = (UUID) gr.get("user_id");
			boolean isFriend = uid != null && friendIds.contains(uid);
			Map<String, Object> gm = mapGuest(gr, isFriend);
			boolean self = viewerId != null && viewerId.equals(uid);
			maskPrivateGuest(gr, gm, isHost, self);
			mappedGuests.add(gm);

			if (viewerId != null && viewerId.equals(uid)) {
				myGuest = gm;
			}

			String st = String.valueOf(gr.get("rsvp_status"));
			int pSize = num(gr.get("party_size"));
			switch (st) {
				case RsvpRules.STATUS_GOING -> goingCount += pSize;
				case RsvpRules.STATUS_MAYBE -> maybeCount += pSize;
				case RsvpRules.STATUS_DECLINED -> declinedCount++;
				case RsvpRules.STATUS_INVITED -> invitedCount++;
				case RsvpRules.STATUS_WAITLIST -> waitlistCount += pSize;
				default -> {}
			}
			if (!RsvpRules.STATUS_DECLINED.equals(st)) {
				Object comp = gr.get("complying_with_theme");
				if (Boolean.TRUE.equals(comp)) complyingCount++;
				else if (Boolean.FALSE.equals(comp)) offThemeCount++;
			}

			if (RsvpRules.REQ_PENDING.equals(gr.get("request_status"))) {
				pendingRequests.add(gm);
			}

			UUID tid = (UUID) gr.get("table_id");
			if (tid != null && seatedByTable.containsKey(tid) && !RsvpRules.STATUS_DECLINED.equals(st)) {
				seatedByTable.get(tid).add(gm);
			}
		}

		List<Map<String, Object>> tablesOut = new ArrayList<>();
		for (Map<String, Object> tr : tableRows) {
			UUID tid = (UUID) tr.get("id");
			int cap = num(tr.get("capacity"));
			List<Map<String, Object>> seated = seatedByTable.getOrDefault(tid, List.of());
			int seatedSeats = 0;
			int friendsHereCount = 0;
			List<String> friendNames = new ArrayList<>();
			for (Map<String, Object> sg : seated) {
				seatedSeats += num(sg.get("partySize"));
				if (Boolean.TRUE.equals(sg.get("isFriend"))) {
					friendsHereCount++;
					friendNames.add(String.valueOf(sg.get("guestName")));
				}
			}

			Map<String, Object> tm = new LinkedHashMap<>();
			tm.put("id", tid);
			tm.put("name", tr.get("name"));
			tm.put("capacity", cap);
			tm.put("offThemeGroup", Boolean.TRUE.equals(tr.get("off_theme_group")));
			tm.put("sortOrder", num(tr.get("sort_order")));
			tm.put("seatedSeats", seatedSeats);
			tm.put("remainingSeats", Math.max(0, cap - seatedSeats));
			tm.put("friendsHereCount", friendsHereCount);
			tm.put("friendNames", friendNames);
			tm.put("guests", seated);
			tablesOut.add(tm);
		}

		Map<String, Object> stats = new LinkedHashMap<>();
		stats.put("goingCount", goingCount);
		stats.put("maybeCount", maybeCount);
		stats.put("declinedCount", declinedCount);
		stats.put("invitedCount", invitedCount);
		stats.put("waitlistCount", waitlistCount);
		stats.put("complyingCount", complyingCount);
		stats.put("offThemeCount", offThemeCount);
		stats.put("pendingRequestsCount", pendingRequests.size());

		Map<String, Object> gathering = mapGatheringSummary(gRow, true);
		gathering.put("hostHandle", gRow.get("host_handle"));
		gathering.put("hostName", gRow.get("host_name"));
		gathering.put("hostAvatar", gRow.get("host_avatar"));

		Map<String, Object> out = new LinkedHashMap<>();
		applyGatheringRatings(List.of(gathering));
		out.put("gathering", gathering);
		out.put("isHost", isHost);
		out.put("tables", tablesOut);
		out.put("guests", mappedGuests);
		out.put("pendingRequests", pendingRequests);
		out.put("myGuest", myGuest);
		out.put("stats", stats);
		return out;
	}

	@Transactional
	public Map<String, Object> respond(UUID me, UUID gatheringId, RespondRsvpRequest req) {
		if (req == null) {
			throw ApiException.bad("RSVP response payload is required.");
		}
		Map<String, Object> g = lockGathering(gatheringId);
		UUID hostUserId = (UUID) g.get("host_user_id");
		String visibility = String.valueOf(g.get("visibility"));
		String inviteCode = String.valueOf(g.get("invite_code"));
		String seatingMode = seatingModeOf(g);

		boolean alreadyGuest = guestExists(gatheringId, me);
		if (!RsvpRules.canViewGathering(visibility, hostUserId, inviteCode, me, alreadyGuest, req.inviteCode())) {
			throw ApiException.forbidden("This gathering is invite-only. Use the host's invite link to RSVP.");
		}

		String status = RsvpRules.normalizeRsvpStatus(req.rsvpStatus());
		int partySize = RsvpRules.cleanPartySize(req.partySize());
		String reservationTime = RsvpRules.cleanReservationTime(req.reservationTime());
		String note = RsvpRules.cleanNote(req.note());

		UUID requestedTableId = req.requestedTableId();
		if (requestedTableId != null) {
			lockTable(gatheringId, requestedTableId);
		}

		String handle = social.ensureProfile(me);
		String displayName = lookupDisplayName(me, handle);

		List<Map<String, Object>> existing = db.queryForList(
				"SELECT id, table_id, requested_table_id, request_status, rsvp_status, show_name_to_guests FROM rsvp_guests WHERE gathering_id = :gid AND user_id = :uid",
				Map.of("gid", gatheringId, "uid", me));
		UUID existingGuestId = existing.isEmpty() ? null : (UUID) existing.get(0).get("id");

		boolean waitlisted = false;
		if (RsvpRules.STATUS_GOING.equals(status)) {
			Integer maxCapacity = intOrNull(g.get("max_capacity"));
			int others = goingHeadcountExcluding(gatheringId, existingGuestId);
			if (RsvpRules.wouldExceedEventCapacity(maxCapacity, others, partySize)) {
				status = RsvpRules.STATUS_WAITLIST;
				waitlisted = true;
			}
		}

		boolean showName = req.showNameToGuests() != null
				? req.showNameToGuests()
				: (existing.isEmpty() || !Boolean.FALSE.equals(existing.get(0).get("show_name_to_guests")));

		boolean pickOwn = RsvpRules.SEATING_PICK_YOUR_OWN.equals(seatingMode);
		boolean canSeatNow = requestedTableId != null && pickOwn && RsvpRules.STATUS_GOING.equals(status);
		String reqStatus = requestedTableId == null
				? RsvpRules.REQ_NONE
				: (canSeatNow ? RsvpRules.REQ_APPROVED : RsvpRules.REQ_PENDING);
		if (waitlisted) {
			reqStatus = RsvpRules.REQ_NONE;
		}

		UUID guestId;
		if (existing.isEmpty()) {
			guestId = db.queryForObject("""
					INSERT INTO rsvp_guests (
					  gathering_id, user_id, guest_name, guest_handle, rsvp_status,
					  complying_with_theme, party_size, reservation_time,
					  table_id, requested_table_id, request_status, note, show_name_to_guests
					) VALUES (
					  :gid, :uid, :name, :handle, :status,
					  :theme, :partySize, :resTime,
					  :tableId, :reqTableId, :reqStatus, :note, :showName
					)
					RETURNING id
					""",
					new MapSqlParameterSource("gid", gatheringId)
							.addValue("uid", me)
							.addValue("name", displayName)
							.addValue("handle", handle)
							.addValue("status", status)
							.addValue("theme", req.complyingWithTheme())
							.addValue("partySize", partySize)
							.addValue("resTime", reservationTime)
							.addValue("tableId", canSeatNow ? requestedTableId : null)
							.addValue("reqTableId", canSeatNow || waitlisted ? null : requestedTableId)
							.addValue("reqStatus", reqStatus)
							.addValue("note", note)
							.addValue("showName", showName),
					UUID.class);
			if (canSeatNow) {
				assertTableHasRoom(gatheringId, requestedTableId, guestId, partySize);
			}
		} else {
			guestId = existingGuestId;
			UUID keepTableId = (RsvpRules.STATUS_DECLINED.equals(status) || waitlisted)
					? null
					: (UUID) existing.get(0).get("table_id");
			if (canSeatNow) {
				assertTableHasRoom(gatheringId, requestedTableId, guestId, partySize);
				keepTableId = requestedTableId;
			}
			UUID effectiveReqTable = requestedTableId != null
					? (canSeatNow || waitlisted ? null : requestedTableId)
					: ((RsvpRules.STATUS_DECLINED.equals(status) || waitlisted) ? null : (UUID) existing.get(0).get("requested_table_id"));
			String effectiveReqStatus = requestedTableId != null
					? reqStatus
					: ((RsvpRules.STATUS_DECLINED.equals(status) || waitlisted) ? RsvpRules.REQ_NONE : String.valueOf(existing.get(0).get("request_status")));

			db.update("""
					UPDATE rsvp_guests
					SET guest_name = :name,
					    guest_handle = :handle,
					    rsvp_status = :status,
					    complying_with_theme = :theme,
					    party_size = :partySize,
					    reservation_time = COALESCE(:resTime, reservation_time),
					    table_id = :tableId,
					    requested_table_id = :reqTableId,
					    request_status = :reqStatus,
					    note = :note,
					    show_name_to_guests = :showName,
					    updated_at = NOW()
					WHERE id = :id
					""",
					new MapSqlParameterSource("id", guestId)
							.addValue("name", displayName)
							.addValue("handle", handle)
							.addValue("status", status)
							.addValue("theme", req.complyingWithTheme())
							.addValue("partySize", partySize)
							.addValue("resTime", reservationTime)
							.addValue("tableId", keepTableId)
							.addValue("reqTableId", effectiveReqTable)
							.addValue("reqStatus", effectiveReqStatus)
							.addValue("note", note)
							.addValue("showName", showName));
		}

		if (!me.equals(hostUserId)) {
			String slug = String.valueOf(g.get("slug"));
			String title = String.valueOf(g.get("title"));
			String kind = String.valueOf(g.get("kind"));
			String summary = waitlisted
					? "@" + handle + " joined the waitlist for " + title + "."
					: RsvpRules.KIND_RESTAURANT.equals(kind)
						? "@" + handle + " requested a table for " + partySize + " at " + title + "."
						: "@" + handle + " responded " + status + " to " + title + ".";
			notifications.notifyOwner(
					hostUserId,
					me,
					"rsvp_response",
					summary,
					"/rsvp/" + slug,
					gatheringId + ":" + me + ":" + status + ":" + requestedTableId);
		}

		Map<String, Object> out = fetchGuestResult(gatheringId, guestId, me);
		out.put("waitlisted", waitlisted);
		if (waitlisted) {
			out.put("message", RsvpRules.WAITLIST_MESSAGE);
		}
		return out;
	}

	@Transactional
	public Map<String, Object> requestTable(UUID me, UUID gatheringId, TableRequestBody req) {
		if (req == null || req.tableId() == null) {
			throw ApiException.bad("Please choose a table.");
		}
		Map<String, Object> g = lockGathering(gatheringId);
		UUID hostUserId = (UUID) g.get("host_user_id");
		String visibility = String.valueOf(g.get("visibility"));
		String inviteCode = String.valueOf(g.get("invite_code"));
		boolean pickOwn = RsvpRules.SEATING_PICK_YOUR_OWN.equals(seatingModeOf(g));

		boolean alreadyGuest = guestExists(gatheringId, me);
		if (!RsvpRules.canViewGathering(visibility, hostUserId, inviteCode, me, alreadyGuest, req.inviteCode())) {
			throw ApiException.forbidden("This gathering is invite-only.");
		}

		Map<String, Object> table = lockTable(gatheringId, req.tableId());
		String handle = social.ensureProfile(me);
		String displayName = lookupDisplayName(me, handle);
		String note = RsvpRules.cleanNote(req.note());

		List<Map<String, Object>> existing = db.queryForList(
				"SELECT id, party_size, rsvp_status FROM rsvp_guests WHERE gathering_id = :gid AND user_id = :uid",
				Map.of("gid", gatheringId, "uid", me));

		UUID guestId;
		int partySize = existing.isEmpty() ? 1 : Math.max(1, num(existing.get(0).get("party_size")));
		String currentStatus = existing.isEmpty() ? RsvpRules.STATUS_GOING : String.valueOf(existing.get(0).get("rsvp_status"));
		boolean waitlisted = RsvpRules.STATUS_WAITLIST.equals(currentStatus);

		if (existing.isEmpty()) {
			Integer maxCapacity = intOrNull(g.get("max_capacity"));
			int others = goingHeadcountExcluding(gatheringId, null);
			if (RsvpRules.wouldExceedEventCapacity(maxCapacity, others, 1)) {
				waitlisted = true;
			}
			String status = waitlisted ? RsvpRules.STATUS_WAITLIST : RsvpRules.STATUS_GOING;
			boolean seatNow = pickOwn && !waitlisted;
			guestId = db.queryForObject("""
					INSERT INTO rsvp_guests (
					  gathering_id, user_id, guest_name, guest_handle, rsvp_status,
					  party_size, table_id, requested_table_id, request_status, note
					) VALUES (
					  :gid, :uid, :name, :handle, :status,
					  1, :tableId, :reqTableId, :reqStatus, :note
					)
					RETURNING id
					""",
					new MapSqlParameterSource("gid", gatheringId)
							.addValue("uid", me)
							.addValue("name", displayName)
							.addValue("handle", handle)
							.addValue("status", status)
							.addValue("tableId", seatNow ? req.tableId() : null)
							.addValue("reqTableId", seatNow || waitlisted ? null : req.tableId())
							.addValue("reqStatus", seatNow ? RsvpRules.REQ_APPROVED : (waitlisted ? RsvpRules.REQ_NONE : RsvpRules.REQ_PENDING))
							.addValue("note", note),
					UUID.class);
			if (seatNow) {
				assertTableHasRoom(gatheringId, req.tableId(), guestId, partySize);
			}
		} else {
			guestId = (UUID) existing.get(0).get("id");
			if (waitlisted) {
				throw ApiException.bad("You're on the waitlist, so you can't claim a table until the host promotes you to Going.");
			}
			boolean seatNow = pickOwn;
			if (seatNow) {
				assertTableHasRoom(gatheringId, req.tableId(), guestId, partySize);
			}
			db.update("""
					UPDATE rsvp_guests
					SET table_id = CASE WHEN :seatNow THEN :reqTableId ELSE table_id END,
					    requested_table_id = CASE WHEN :seatNow THEN NULL ELSE :reqTableId END,
					    request_status = CASE WHEN :seatNow THEN 'APPROVED' ELSE 'PENDING' END,
					    rsvp_status = CASE WHEN rsvp_status IN ('INVITED', 'DECLINED') THEN 'GOING' ELSE rsvp_status END,
					    note = CASE WHEN :note <> '' THEN :note ELSE note END,
					    updated_at = NOW()
					WHERE id = :id
					""",
					new MapSqlParameterSource("id", guestId)
							.addValue("seatNow", seatNow)
							.addValue("reqTableId", req.tableId())
							.addValue("note", note));
			// If they were INVITED/DECLINED and become GOING, re-check event capacity.
			if (RsvpRules.STATUS_INVITED.equals(currentStatus) || RsvpRules.STATUS_DECLINED.equals(currentStatus)) {
				Integer maxCapacity = intOrNull(g.get("max_capacity"));
				int others = goingHeadcountExcluding(gatheringId, guestId);
				if (RsvpRules.wouldExceedEventCapacity(maxCapacity, others, partySize)) {
					db.update("""
							UPDATE rsvp_guests
							SET rsvp_status = 'WAITLIST', table_id = NULL, requested_table_id = NULL, request_status = 'NONE', updated_at = NOW()
							WHERE id = :id
							""", Map.of("id", guestId));
					waitlisted = true;
				}
			}
		}

		if (!me.equals(hostUserId)) {
			String slug = String.valueOf(g.get("slug"));
			String msg = pickOwn && !waitlisted
					? "@" + handle + " claimed a seat at " + table.get("name") + "."
					: "@" + handle + " requested to sit at " + table.get("name") + ".";
			notifications.notifyOwner(
					hostUserId,
					me,
					"rsvp_table_request",
					msg,
					"/rsvp/" + slug,
					gatheringId + ":tblreq:" + me + ":" + req.tableId());
		}

		Map<String, Object> out = fetchGuestResult(gatheringId, guestId, me);
		out.put("waitlisted", waitlisted);
		out.put("seated", pickOwn && !waitlisted);
		if (waitlisted) {
			out.put("message", RsvpRules.WAITLIST_MESSAGE);
		}
		return out;
	}

	@Transactional
	public Map<String, Object> decideGuest(UUID hostId, UUID gatheringId, UUID guestId, GuestDecisionRequest req) {
		if (req == null) {
			throw ApiException.bad("Decision payload is required.");
		}
		requireHost(gatheringId, hostId);
		Map<String, Object> g = lockGathering(gatheringId);
		String action = RsvpRules.normalizeDecisionAction(req.action());

		List<Map<String, Object>> rows = db.queryForList(
				"SELECT * FROM rsvp_guests WHERE id = :id AND gathering_id = :gid",
				Map.of("id", guestId, "gid", gatheringId));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Guest record not found.");
		}
		Map<String, Object> guest = rows.get(0);
		int partySize = num(guest.get("party_size"));
		UUID guestUserId = (UUID) guest.get("user_id");

		if (RsvpRules.ACTION_PROMOTE.equals(action)) {
			if (!RsvpRules.STATUS_WAITLIST.equals(String.valueOf(guest.get("rsvp_status")))) {
				throw ApiException.bad("Only waitlisted guests can be promoted to Going.");
			}
			Integer maxCapacity = intOrNull(g.get("max_capacity"));
			int others = goingHeadcountExcluding(gatheringId, guestId);
			if (RsvpRules.wouldExceedEventCapacity(maxCapacity, others, partySize)) {
				throw ApiException.bad("There isn't enough space to promote this guest to Going yet.");
			}
			db.update("""
					UPDATE rsvp_guests
					SET rsvp_status = 'GOING',
					    updated_at = NOW()
					WHERE id = :id
					""", Map.of("id", guestId));
			if (guestUserId != null && !guestUserId.equals(hostId)) {
				notifications.notifyOwner(
						guestUserId,
						hostId,
						"rsvp_promoted",
						"You're off the waitlist and marked as Going for " + g.get("title") + "!",
						"/rsvp/" + g.get("slug"),
						guestId + ":PROMOTED");
			}
			return fetchGuestResult(gatheringId, guestId, hostId);
		}

		if (RsvpRules.ACTION_DECLINE.equals(action)) {
			db.update("""
					UPDATE rsvp_guests
					SET requested_table_id = NULL,
					    request_status = 'DECLINED',
					    updated_at = NOW()
					WHERE id = :id
					""", Map.of("id", guestId));
			if (guestUserId != null && !guestUserId.equals(hostId)) {
				notifications.notifyOwner(
						guestUserId,
						hostId,
						"rsvp_table_declined",
						"Your table request for " + g.get("title") + " could not be approved.",
						"/rsvp/" + g.get("slug"),
						guestId + ":DECLINED");
			}
			return fetchGuestResult(gatheringId, guestId, hostId);
		}

		UUID targetTableId = req.tableId() != null ? req.tableId() : (UUID) guest.get("requested_table_id");
		if (RsvpRules.ACTION_ASSIGN.equals(action) && targetTableId == null) {
			db.update("""
					UPDATE rsvp_guests
					SET table_id = NULL,
					    updated_at = NOW()
					WHERE id = :id
					""", Map.of("id", guestId));
			return fetchGuestResult(gatheringId, guestId, hostId);
		}
		if (targetTableId == null) {
			throw ApiException.bad("No target table specified to approve or assign.");
		}

		Map<String, Object> table = lockTable(gatheringId, targetTableId);
		int capacity = num(table.get("capacity"));
		Integer seatedExcluding = db.queryForObject("""
				SELECT COALESCE(SUM(party_size), 0)
				FROM rsvp_guests
				WHERE gathering_id = :gid
				  AND table_id = :tid
				  AND id <> :guestId
				  AND rsvp_status <> 'DECLINED'
				  AND rsvp_status <> 'WAITLIST'
				""",
				Map.of("gid", gatheringId, "tid", targetTableId, "guestId", guestId),
				Integer.class);
		RsvpRules.requireSeatCapacity(seatedExcluding == null ? 0 : seatedExcluding, partySize, capacity, String.valueOf(table.get("name")));

		String nextReqStatus = RsvpRules.ACTION_APPROVE.equals(action) ? RsvpRules.REQ_APPROVED : RsvpRules.REQ_NONE;
		db.update("""
				UPDATE rsvp_guests
				SET table_id = :tid,
				    requested_table_id = NULL,
				    request_status = :reqStatus,
				    updated_at = NOW()
				WHERE id = :id
				""",
				new MapSqlParameterSource("id", guestId)
						.addValue("tid", targetTableId)
						.addValue("reqStatus", nextReqStatus));

		if (guestUserId != null && !guestUserId.equals(hostId)) {
			notifications.notifyOwner(
					guestUserId,
					hostId,
					"rsvp_table_approved",
					"You've been seated at " + table.get("name") + " for " + g.get("title") + "!",
					"/rsvp/" + g.get("slug"),
					guestId + ":APPROVED:" + targetTableId);
		}

		return fetchGuestResult(gatheringId, guestId, hostId);
	}

	@Transactional
	public Map<String, Object> groupOffTheme(UUID hostId, UUID gatheringId) {
		requireHost(gatheringId, hostId);
		List<Map<String, Object>> offThemeGuests = db.queryForList("""
				SELECT id, party_size
				FROM rsvp_guests
				WHERE gathering_id = :gid
				  AND complying_with_theme = FALSE
				  AND rsvp_status <> 'DECLINED'
				""", Map.of("gid", gatheringId));

		int totalSeats = 0;
		for (Map<String, Object> gu : offThemeGuests) {
			totalSeats += num(gu.get("party_size"));
		}

		List<Map<String, Object>> existingOff = db.queryForList("""
				SELECT id, name, capacity, off_theme_group, sort_order
				FROM rsvp_tables
				WHERE gathering_id = :gid AND off_theme_group = TRUE
				ORDER BY sort_order ASC, created_at ASC
				LIMIT 1
				""", Map.of("gid", gatheringId));

		UUID offTableId;
		String offTableName;
		int offTableCap;

		if (existingOff.isEmpty()) {
			offTableCap = Math.min(RsvpRules.MAX_TABLE_CAPACITY, Math.max(12, totalSeats));
			offTableName = RsvpRules.FREE_STYLE_TABLE;
			Integer maxOrder = db.queryForObject(
					"SELECT COALESCE(MAX(sort_order), -1) FROM rsvp_tables WHERE gathering_id = :gid",
					Map.of("gid", gatheringId),
					Integer.class);
			offTableId = db.queryForObject("""
					INSERT INTO rsvp_tables (gathering_id, name, capacity, off_theme_group, sort_order)
					VALUES (:gid, :name, :cap, TRUE, :ord)
					RETURNING id
					""",
					new MapSqlParameterSource("gid", gatheringId)
							.addValue("name", offTableName)
							.addValue("cap", offTableCap)
							.addValue("ord", (maxOrder == null ? 0 : maxOrder) + 1),
					UUID.class);
		} else {
			offTableId = (UUID) existingOff.get(0).get("id");
			offTableName = String.valueOf(existingOff.get(0).get("name"));
			offTableCap = num(existingOff.get(0).get("capacity"));
			if (totalSeats > offTableCap) {
				offTableCap = Math.min(RsvpRules.MAX_TABLE_CAPACITY, totalSeats);
				db.update("UPDATE rsvp_tables SET capacity = :cap WHERE id = :id",
						Map.of("cap", offTableCap, "id", offTableId));
			}
		}

		int moved = db.update("""
				UPDATE rsvp_guests
				SET table_id = :tid,
				    requested_table_id = NULL,
				    request_status = 'NONE',
				    updated_at = NOW()
				WHERE gathering_id = :gid
				  AND complying_with_theme = FALSE
				  AND rsvp_status <> 'DECLINED'
				""", Map.of("tid", offTableId, "gid", gatheringId));

		Map<String, Object> tableOut = new LinkedHashMap<>();
		tableOut.put("id", offTableId);
		tableOut.put("name", offTableName);
		tableOut.put("capacity", offTableCap);
		tableOut.put("offThemeGroup", true);

		Map<String, Object> out = new LinkedHashMap<>();
		out.put("table", tableOut);
		out.put("movedCount", moved);
		return out;
	}

	@Transactional
	public Map<String, Object> inviteFriends(UUID hostId, UUID gatheringId, InviteFriendsRequest req) {
		Map<String, Object> g = requireHost(gatheringId, hostId);
		if (req == null || req.handles() == null || req.handles().isEmpty()) {
			throw ApiException.bad("Enter at least one @handle to invite.");
		}
		if (req.handles().size() > 50) {
			throw ApiException.bad("You can invite up to 50 friends at a time.");
		}

		String slug = String.valueOf(g.get("slug"));
		String inviteCode = String.valueOf(g.get("invite_code"));
		String title = String.valueOf(g.get("title"));
		String venueName = String.valueOf(g.get("venue_name"));
		String themeLabel = String.valueOf(g.get("theme_label"));
		String invitePath = "/rsvp/" + slug + "?code=" + inviteCode;
		String dmBody = RsvpRules.formatInviteDm(title, venueName, themeLabel, invitePath);
		String hostHandle = social.ensureProfile(hostId);

		List<String> invited = new ArrayList<>();
		List<String> notFound = new ArrayList<>();
		Set<String> seen = new HashSet<>();

		for (String raw : req.handles()) {
			String h = RsvpRules.cleanHandle(raw);
			if (h.isEmpty() || !seen.add(h)) continue;
			List<Map<String, Object>> profiles = db.queryForList(
					"SELECT user_id, handle, display_name FROM user_profiles WHERE LOWER(handle) = :h LIMIT 1",
					Map.of("h", h));
			if (profiles.isEmpty()) {
				notFound.add(h);
				continue;
			}
			UUID targetUserId = (UUID) profiles.get(0).get("user_id");
			if (hostId.equals(targetUserId)) continue;
			String targetHandle = String.valueOf(profiles.get(0).get("handle"));
			String targetName = profiles.get(0).get("display_name") != null
					? String.valueOf(profiles.get(0).get("display_name"))
					: "@" + targetHandle;

			db.update("""
					INSERT INTO rsvp_guests (
					  gathering_id, user_id, guest_name, guest_handle, rsvp_status, party_size
					) VALUES (
					  :gid, :uid, :name, :handle, 'INVITED', 1
					)
					ON CONFLICT (gathering_id, user_id) WHERE user_id IS NOT NULL
					DO NOTHING
					""",
					new MapSqlParameterSource("gid", gatheringId)
							.addValue("uid", targetUserId)
							.addValue("name", targetName)
							.addValue("handle", targetHandle));

			notifications.notifyOwner(
					targetUserId,
					hostId,
					"rsvp_invite",
					"@" + hostHandle + " invited you to " + title + ".",
					invitePath,
					gatheringId + ":invite:" + targetUserId);
			mirrorToDm(hostId, targetUserId, dmBody);
			invited.add(targetHandle);
		}

		Map<String, Object> out = new LinkedHashMap<>();
		out.put("invited", invited);
		out.put("notFound", notFound);
		out.put("invitePath", invitePath);
		return out;
	}

	@Transactional
	public Map<String, Object> addTable(UUID hostId, UUID gatheringId, AddTableRequest req) {
		requireHost(gatheringId, hostId);
		if (req == null) {
			throw ApiException.bad("Table details are required.");
		}
		String name = RsvpRules.requireTableName(req.name());
		int cap = RsvpRules.cleanCapacity(req.capacity());
		boolean offTheme = Boolean.TRUE.equals(req.offThemeGroup());

		Integer maxOrder = db.queryForObject(
				"SELECT COALESCE(MAX(sort_order), -1) FROM rsvp_tables WHERE gathering_id = :gid",
				Map.of("gid", gatheringId),
				Integer.class);
		int sortOrder = (maxOrder == null ? -1 : maxOrder) + 1;

		UUID tableId = db.queryForObject("""
				INSERT INTO rsvp_tables (gathering_id, name, capacity, off_theme_group, sort_order)
				VALUES (:gid, :name, :cap, :offTheme, :ord)
				RETURNING id
				""",
				new MapSqlParameterSource("gid", gatheringId)
						.addValue("name", name)
						.addValue("cap", cap)
						.addValue("offTheme", offTheme)
						.addValue("ord", sortOrder),
				UUID.class);

		Map<String, Object> table = new LinkedHashMap<>();
		table.put("id", tableId);
		table.put("name", name);
		table.put("capacity", cap);
		table.put("offThemeGroup", offTheme);
		table.put("sortOrder", sortOrder);
		table.put("seatedSeats", 0);
		table.put("remainingSeats", cap);
		table.put("friendsHereCount", 0);
		table.put("friendNames", List.of());
		table.put("guests", List.of());

		Map<String, Object> out = new LinkedHashMap<>();
		out.put("table", table);
		return out;
	}

	private Map<String, Object> lockGathering(UUID id) {
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT * FROM rsvp_gatherings WHERE id = :id FOR UPDATE",
				Map.of("id", id));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Gathering not found.");
		}
		return rows.get(0);
	}

	private Map<String, Object> lockTable(UUID gatheringId, UUID tableId) {
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT * FROM rsvp_tables WHERE id = :tid AND gathering_id = :gid FOR UPDATE",
				Map.of("tid", tableId, "gid", gatheringId));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Table not found for this gathering.");
		}
		return rows.get(0);
	}

	private int goingHeadcountExcluding(UUID gatheringId, UUID guestId) {
		Integer n;
		if (guestId == null) {
			n = db.queryForObject("""
					SELECT COALESCE(SUM(party_size), 0)
					FROM rsvp_guests
					WHERE gathering_id = :gid AND rsvp_status = 'GOING'
					""", Map.of("gid", gatheringId), Integer.class);
		} else {
			n = db.queryForObject("""
					SELECT COALESCE(SUM(party_size), 0)
					FROM rsvp_guests
					WHERE gathering_id = :gid AND rsvp_status = 'GOING' AND id <> :guestId
					""", Map.of("gid", gatheringId, "guestId", guestId), Integer.class);
		}
		return n == null ? 0 : n;
	}

	private void assertTableHasRoom(UUID gatheringId, UUID tableId, UUID guestId, int partySize) {
		Map<String, Object> table = lockTable(gatheringId, tableId);
		Integer seatedExcluding = db.queryForObject("""
				SELECT COALESCE(SUM(party_size), 0)
				FROM rsvp_guests
				WHERE gathering_id = :gid
				  AND table_id = :tid
				  AND id <> :guestId
				  AND rsvp_status <> 'DECLINED'
				  AND rsvp_status <> 'WAITLIST'
				""",
				Map.of("gid", gatheringId, "tid", tableId, "guestId", guestId),
				Integer.class);
		RsvpRules.requireSeatCapacity(
				seatedExcluding == null ? 0 : seatedExcluding,
				partySize,
				num(table.get("capacity")),
				String.valueOf(table.get("name")));
	}

	private static String seatingModeOf(Map<String, Object> g) {
		Object mode = g.get("seating_mode");
		return mode == null ? RsvpRules.SEATING_PICK_YOUR_OWN : String.valueOf(mode);
	}

	private static Integer intOrNull(Object v) {
		return v instanceof Number n ? n.intValue() : null;
	}

	private Map<String, Object> requireGathering(UUID id) {
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT * FROM rsvp_gatherings WHERE id = :id",
				Map.of("id", id));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Gathering not found.");
		}
		return rows.get(0);
	}

	private Map<String, Object> requireHost(UUID gatheringId, UUID actorId) {
		Map<String, Object> g = requireGathering(gatheringId);
		if (!actorId.equals(g.get("host_user_id"))) {
			throw ApiException.forbidden("Only the host can manage guests and tables.");
		}
		return g;
	}

	private Map<String, Object> requireTableInGathering(UUID gatheringId, UUID tableId) {
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT * FROM rsvp_tables WHERE id = :tid AND gathering_id = :gid",
				Map.of("tid", tableId, "gid", gatheringId));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Table not found for this gathering.");
		}
		return rows.get(0);
	}

	private boolean guestExists(UUID gatheringId, UUID userId) {
		Integer cnt = db.queryForObject(
				"SELECT COUNT(*) FROM rsvp_guests WHERE gathering_id = :gid AND user_id = :uid",
				Map.of("gid", gatheringId, "uid", userId),
				Integer.class);
		return cnt != null && cnt > 0;
	}

	private Set<UUID> loadFriendIds(UUID viewerId) {
		if (viewerId == null) return Set.of();
		List<UUID> ids = db.queryForList(
				"SELECT following_id FROM user_follows WHERE follower_id = :viewer AND status = 'ACCEPTED'",
				Map.of("viewer", viewerId),
				UUID.class);
		return new HashSet<>(ids);
	}

	private String lookupDisplayName(UUID userId, String fallbackHandle) {
		List<Map<String, Object>> rows = db.queryForList(
				"SELECT display_name FROM user_profiles WHERE user_id = :uid LIMIT 1",
				Map.of("uid", userId));
		if (!rows.isEmpty() && rows.get(0).get("display_name") != null) {
			String dn = String.valueOf(rows.get(0).get("display_name")).trim();
			if (!dn.isEmpty()) return dn;
		}
		return "@" + fallbackHandle;
	}

	private Map<String, Object> fetchGuestResult(UUID gatheringId, UUID guestId, UUID viewerId) {
		List<Map<String, Object>> rows = db.queryForList("""
				SELECT
				  gu.*,
				  p.display_name AS profile_name,
				  p.handle AS profile_handle,
				  p.avatar_url AS profile_avatar,
				  t.name AS table_name,
				  rt.name AS requested_table_name
				FROM rsvp_guests gu
				LEFT JOIN user_profiles p ON p.user_id = gu.user_id
				LEFT JOIN rsvp_tables t ON t.id = gu.table_id
				LEFT JOIN rsvp_tables rt ON rt.id = gu.requested_table_id
				WHERE gu.id = :id AND gu.gathering_id = :gid
				""", Map.of("id", guestId, "gid", gatheringId));
		if (rows.isEmpty()) {
			throw ApiException.notFound("Guest not found.");
		}
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("guest", mapGuest(rows.get(0), false));
		return out;
	}

	private void mirrorToDm(UUID senderId, UUID recipientId, String body) {
		try {
			social.ensureProfile(senderId);
			social.ensureProfile(recipientId);
			UUID[] pair = SocialPhasesRules.orderedPair(senderId, recipientId);
			List<Map<String, Object>> existing = db.queryForList(
					"SELECT id, status FROM dm_threads WHERE user_a_id = :a AND user_b_id = :b",
					Map.of("a", pair[0], "b", pair[1]));
			UUID threadId;
			if (!existing.isEmpty()) {
				threadId = (UUID) existing.get(0).get("id");
			} else {
				threadId = db.queryForObject("""
						INSERT INTO dm_threads (user_a_id, user_b_id, status, initiator_id)
						VALUES (:a, :b, 'REQUEST', :me)
						RETURNING id
						""",
						new MapSqlParameterSource("a", pair[0])
								.addValue("b", pair[1])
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
		} catch (Exception ignored) {
			// Notification already delivered; do not fail invite if DM mirror encounters a constraint
		}
	}

	/** Adds averageRating / ratingCount to public gatherings in one grouped query; private ones stay un-rated. */
	private void applyGatheringRatings(List<Map<String, Object>> gatherings) {
		if (ratings == null || gatherings.isEmpty()) return;
		List<UUID> ids = new ArrayList<>();
		for (Map<String, Object> g : gatherings) {
			if ("PUBLIC".equalsIgnoreCase(String.valueOf(g.get("visibility"))) && g.get("id") instanceof UUID id) ids.add(id);
		}
		var summaries = ratings.gatheringSummaries(ids);
		for (Map<String, Object> g : gatherings) {
			boolean pub = "PUBLIC".equalsIgnoreCase(String.valueOf(g.get("visibility")));
			g.put("rateable", pub);
			if (!pub) continue;
			var s = g.get("id") instanceof UUID id
					? summaries.getOrDefault(id, za.vula.api.ratings.EventRatingService.Summary.NONE)
					: za.vula.api.ratings.EventRatingService.Summary.NONE;
			g.put("averageRating", s.average());
			g.put("ratingCount", s.count());
		}
	}

	private static Map<String, Object> mapGatheringSummary(Map<String, Object> r, boolean includeInviteCode) {
		String slug = String.valueOf(r.get("slug"));
		String code = String.valueOf(r.get("invite_code"));
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", r.get("id"));
		m.put("slug", slug);
		m.put("hostUserId", r.get("host_user_id"));
		m.put("shopId", r.get("shop_id"));
		m.put("shopSlug", r.get("shop_slug"));
		m.put("shopName", r.get("shop_name"));
		// Verified badge (V85): a linked restaurant / church shop profile that an admin verified.
		m.put("isVerified", Boolean.TRUE.equals(r.get("shop_is_verified")));
		m.put("kind", r.get("kind"));
		m.put("title", r.get("title"));
		m.put("description", r.get("description"));
		m.put("posterUrl", r.get("poster_url"));
		m.put("venueName", r.get("venue_name"));
		m.put("city", r.get("city"));
		m.put("eventDate", toIso(r.get("event_date")));
		m.put("themeLabel", r.get("theme_label"));
		m.put("visibility", r.get("visibility"));
		m.put("maxCapacity", r.get("max_capacity"));
		m.put("seatingMode", r.get("seating_mode") == null ? RsvpRules.SEATING_PICK_YOUR_OWN : r.get("seating_mode"));
		m.put("sector", r.get("sector"));
		m.put("subCategory", r.get("sub_category"));
		m.put("serviceSchedule", r.get("service_schedule"));
		m.put("latitude", r.get("latitude"));
		m.put("longitude", r.get("longitude"));
		m.put("mapsUrl", r.get("maps_url"));
		if (includeInviteCode) {
			m.put("inviteCode", code);
			m.put("invitePath", "/rsvp/" + slug + "?code=" + code);
		}
		m.put("createdAt", toIso(r.get("created_at")));
		return m;
	}

	private static void maskPrivateGuest(Map<String, Object> row, Map<String, Object> mapped, boolean isHost, boolean self) {
		if (isHost || self) return;
		if (!Boolean.FALSE.equals(row.get("show_name_to_guests"))) return;
		mapped.put("guestName", RsvpRules.PRIVATE_GUEST);
		mapped.put("guestHandle", null);
		mapped.put("avatarUrl", null);
		mapped.put("userId", null);
		mapped.put("note", "");
		mapped.put("isFriend", false);
		mapped.put("privateGuest", true);
	}

	private static Map<String, Object> mapGuest(Map<String, Object> r, boolean isFriend) {
		String name = r.get("profile_name") != null && !String.valueOf(r.get("profile_name")).isBlank()
				? String.valueOf(r.get("profile_name"))
				: String.valueOf(r.get("guest_name"));
		String handle = r.get("profile_handle") != null
				? String.valueOf(r.get("profile_handle"))
				: (r.get("guest_handle") != null ? String.valueOf(r.get("guest_handle")) : null);
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", r.get("id"));
		m.put("userId", r.get("user_id"));
		m.put("guestName", name);
		m.put("guestHandle", handle);
		m.put("avatarUrl", r.get("profile_avatar"));
		m.put("rsvpStatus", r.get("rsvp_status"));
		m.put("complyingWithTheme", r.get("complying_with_theme"));
		m.put("partySize", num(r.get("party_size")));
		m.put("reservationTime", r.get("reservation_time"));
		m.put("tableId", r.get("table_id"));
		m.put("tableName", r.get("table_name"));
		m.put("requestedTableId", r.get("requested_table_id"));
		m.put("requestedTableName", r.get("requested_table_name"));
		m.put("requestStatus", r.get("request_status"));
		m.put("note", r.get("note"));
		m.put("showNameToGuests", !Boolean.FALSE.equals(r.get("show_name_to_guests")));
		m.put("isFriend", isFriend);
		m.put("updatedAt", toIso(r.get("updated_at")));
		return m;
	}

	private static int num(Object v) {
		return v instanceof Number n ? n.intValue() : 0;
	}

	private static String toIso(Object v) {
		if (v == null) return null;
		if (v instanceof OffsetDateTime odt) return odt.toInstant().toString();
		if (v instanceof Timestamp ts) return ts.toInstant().toString();
		if (v instanceof Instant ins) return ins.toString();
		return v.toString();
	}
}

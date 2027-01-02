package za.vula.api.service;

import za.vula.api.security.AccessPolicy;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.campus.ActivityMatch;
import za.vula.api.campus.CampusAccess;
import za.vula.api.campus.UniversityDirectory;
import za.vula.api.common.ApiException;
import za.vula.api.payments.PaymentRails;
import za.vula.api.common.Util;
import za.vula.api.domain.Event;
import za.vula.api.domain.EventInterest;
import za.vula.api.domain.Organizer;
import za.vula.api.listing.ExternalListing;
import za.vula.api.attendance.SeriesService;
import za.vula.api.domain.Staff;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.User;
import za.vula.api.repo.EventInterestRepo;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrganizerFollowRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.PayoutRepo;
import za.vula.api.repo.StaffRepo;
import za.vula.api.repo.TicketRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.JwtService;

@Service
public class CatalogService {
	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.service.RoleService roleService;
	private final OrganizerRepo organizers;
	private final EventRepo events;
	private final TicketTypeRepo types;
	private final UserRepo users;
	private final StaffRepo staffRepo;
	private final PayoutRepo payouts;
	private final JwtService jwt;
	private final org.springframework.security.crypto.password.PasswordEncoder encoder;
	private final GeoNoticeService cityNotices;
	private final EventInterestRepo interests;
	private final GrowthService growth;
	private final TicketRepo tickets;
	private final OrganizerFollowRepo follows;
	private final za.vula.api.seo.IndexNowPinger indexNow;

	/** Event & organiser rating badges (V84). Optional so unit tests that build this service by hand keep working. */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	private za.vula.api.ratings.EventRatingService ratings;

	public CatalogService(OrganizerRepo organizers, EventRepo events, TicketTypeRepo types, UserRepo users,
			StaffRepo staffRepo, PayoutRepo payouts, JwtService jwt,
			org.springframework.security.crypto.password.PasswordEncoder encoder, GeoNoticeService cityNotices,
			EventInterestRepo interests, GrowthService growth, TicketRepo tickets, OrganizerFollowRepo follows,
			za.vula.api.seo.IndexNowPinger indexNow) {
		this.organizers = organizers;
		this.events = events;
		this.types = types;
		this.users = users;
		this.staffRepo = staffRepo;
		this.payouts = payouts;
		this.jwt = jwt;
		this.encoder = encoder;
		this.cityNotices = cityNotices;
		this.interests = interests;
		this.growth = growth;
		this.tickets = tickets;
		this.follows = follows;
		this.indexNow = indexNow;
	}

	@Transactional
	public Organizer apply(User user, Map<String, Object> body) {
		Organizer existing = organizers.findByUserId(user.getId()).orElse(null);
		if (existing != null && !"rejected".equals(existing.getStatus())) {
			throw ApiException.conflict("You already have an organiser application");
		}
		// A declined applicant fixes their details and sends the same application again.
		Organizer o = existing != null ? existing : new Organizer();
		o.setUserId(user.getId());
		o.setRejectionReason(null);
		o.setBusinessName(req(body, "businessName"));
		o.setBusinessType(req(body, "businessType"));
		o.setCipcNumber(opt(body, "cipcNumber"));
		o.setBankName(req(body, "bankName"));
		String acc = req(body, "accountNumber");
		o.setBankAccountLast4(acc.length() < 4 ? acc : acc.substring(acc.length() - 4));
		o.setBankAccountHolder(req(body, "accountHolder"));
		o.setBankBranchCode(opt(body, "branchCode"));
		o.setContactEmail(opt(body, "contactEmail") != null ? opt(body, "contactEmail") : user.getEmail());
		if (o.getContactEmail() == null) {
			o.setContactEmail(user.getPhone() + "@vula.local");
		}
		o.setStatus("pending_review");
		if (!user.grantedRoles().contains("organizer")) {
			roleService.request(user, "organizer", "Organiser application: " + o.getBusinessName());
		}
		return organizers.save(o);
	}

	public Organizer requireOrganizer(User user) {
		Organizer o = organizers.findByUserId(user.getId())
				.orElseThrow(() -> ApiException.forbidden("Become an organiser first"));
		if (!o.isApproved() && !AccessPolicy.isAdmin(user.getRole())) {
			throw ApiException.forbidden("Your organiser account is " + o.getStatus().replace('_', ' '));
		}
		return o;
	}

	@Transactional
	public Event createEvent(User user, Map<String, Object> body) {
		Organizer o = requireOrganizer(user);
		Event e = new Event();
		e.setOrganizerId(o.getId());
		applyEvent(e, body);
		requireEventBasics(e);
		if (ExternalListing.isDropIn(e)) SeriesService.configure(e, body);
		e.setStatus("draft");
		e.setSlug(Util.slugify(e.getTitle()));
		e = events.save(e);
		saveTypes(e, body);
		refreshCapacity(e);
		return events.save(e);
	}

	/** Name the missing field instead of letting a database not-null error surface. */
	static void requireEventBasics(Event e) {
		java.util.LinkedHashMap<String, Object> need = new java.util.LinkedHashMap<>();
		need.put("title", e.getTitle());
		need.put("description", e.getDescription());
		need.put("category", e.getCategory());
		need.put("start date and time", e.getStartDateTime());
		need.put("end date and time", e.getEndDateTime());
		need.put("venue name", e.getVenueName());
		need.put("venue address", e.getVenueAddress());
		need.put("city", e.getCity());
		for (var entry : need.entrySet()) {
			Object v = entry.getValue();
			if (v == null || (v instanceof String str && str.isBlank())) {
				throw ApiException.bad("Add the event's " + entry.getKey());
			}
		}
	}

	@Transactional
	public Event updateEvent(User user, UUID id, Map<String, Object> body) {
		Event e = owned(user, id);
		String oldBanner = e.getBannerImageUrl();
		boolean wasExternal = ExternalListing.isExternal(e);
		boolean wasDropIn = ExternalListing.isDropIn(e);
		applyEvent(e, body);
		if (wasDropIn != ExternalListing.isDropIn(e)) {
			throw ApiException.bad("Create a new listing to switch between drop-in and ticketed events");
		}
		if (!wasExternal && za.vula.api.listing.ExternalListing.isExternal(e)) {
			retireTicketTypes(e);
		}
		if (body.get("ticketTypes") instanceof List<?>) {
			saveTypes(e, body);
		}
		refreshCapacity(e);
		e = events.save(e);
		if (media != null && body.containsKey("bannerImageUrl")) {
			events.flush();
			media.releaseBanner(oldBanner, e.getBannerImageUrl());
		}
		if ("published".equals(e.getStatus())) {
			// External listings are not on sale on Azantix, so city subscribers get no "on Azantix" notice.
			if (!ExternalListing.isExternal(e) && !ExternalListing.isDropIn(e)) cityNotices.onChange(e);
			indexNow.eventChanged(e);
		}
		return e;
	}

	@Transactional
	public Event publish(User user, UUID id) {
		Event e = owned(user, id);
		boolean fresh = !"published".equals(e.getStatus());
		boolean external = ExternalListing.isExternal(e);
		boolean dropIn = ExternalListing.isDropIn(e);
		if (dropIn) {
			requireEventBasics(e);
		} else if (external) {
			// Shown here, sold elsewhere: the official link replaces the ticket type, and every basic must be filled in.
			requireEventBasics(e);
			za.vula.api.listing.ExternalListing.requirePublishable(e);
		} else if (types.findByEventIdAndActiveTrueOrderBySortOrderAsc(e.getId()).isEmpty()) {
			throw ApiException.bad("Add at least one ticket type before publishing");
		}
		if (e.getVenueName() == null || e.getVenueName().isBlank()) {
			throw ApiException.bad("Add a place before publishing");
		}
		requireCampusForStudents(e);
		if (e.isStudentGated()
				&& !java.util.Arrays.stream(e.getCampus().split(",")).allMatch(c -> UniversityDirectory.knownName(c.trim()))) {
			throw ApiException.bad("Pick institutions from the list");
		}
		e.setStatus("published");
		e.setPublishedAt(OffsetDateTime.now());
		e = events.save(e);
		if (dropIn && series != null) series.ensure(e);
		indexNow.eventChanged(e);
		if (external || dropIn) {
			// No "tickets on sale" alerts for external and drop-in listings.
			return e;
		}
		cityNotices.onChange(e);
		if (fresh) {
			// Followers of the organiser, tagged artists and venue hear once each (deduped, rate limited).
			if (followAlerts != null) followAlerts.announce(e);
			else growth.onEventPublished(e);
		}
		return e;
	}

	@org.springframework.beans.factory.annotation.Autowired(required = false)
	@org.springframework.context.annotation.Lazy
	private za.vula.api.follow.FollowService followAlerts;

	public Event owned(User user, UUID id) {
		Event e = events.findById(id).orElseThrow(() -> ApiException.notFound("Event not found"));
		Organizer o = organizers.findByUserId(user.getId()).orElse(null);
		if (!AccessPolicy.isAdmin(user.getRole()) && (o == null || !o.getId().equals(e.getOrganizerId()))) {
			throw ApiException.forbidden("You do not own this event");
		}
		return e;
	}

	public Event publicEvent(String slugOrId, User viewer) {
		Event e = events.findBySlug(slugOrId).orElse(null);
		if (e == null) {
			try {
				e = events.findById(UUID.fromString(slugOrId)).orElse(null);
			} catch (Exception ignored) {
			}
		}
		if (e == null || !canSee(e, viewer)) {
			throw ApiException.notFound("Event not found");
		}
		return e;
	}

	public List<Event> published(String city, String category, String q, String country, String campus, String community,
			User viewer) {
		String scopedCampus = requestedCampus(campus, viewer);
		return events.findByStatusOrderByStartDateTimeAsc("published").stream()
				.filter(e -> canSee(e, viewer))
				.filter(e -> city == null || city.isBlank() || e.getCity().equalsIgnoreCase(city))
				.filter(e -> category == null || category.isBlank() || e.getCategory().equalsIgnoreCase(category))
				.filter(e -> country == null || country.isBlank() || (e.getCountry() != null && e.getCountry().equalsIgnoreCase(country)))
				.filter(e -> scopedCampus == null || CampusAccess.belongsTo(e.getCampus(), scopedCampus))
				.filter(e -> community == null || community.isBlank()
						|| (e.getCommunity() != null && e.getCommunity().equalsIgnoreCase(community)))
				.filter(e -> q == null || q.isBlank()
						|| e.getTitle().toLowerCase().contains(q.toLowerCase())
						|| e.getVenueName().toLowerCase().contains(q.toLowerCase()))
				.toList();
	}

	/**
	 * Every upcoming published event, as one small row each, for the all-locations map. The same visibility rules as
	 * the event list apply (campus-only events stay hidden from people who are not verified for that campus).
	 * Interest is a count only. Events with no point use the city centre, flagged precision=city, for the heat layer.
	 */
	public Map<String, Object> mapSpots(User viewer, OffsetDateTime now) {
		List<Event> base = events
				.findByStatusAndStartDateTimeGreaterThanEqualOrderByStartDateTimeAsc("published", now.minusDays(7)).stream()
				.filter(e -> e.getCancelledAt() == null)
				.filter(e -> canSee(e, viewer))
				.filter(e -> e.getCountry() == null || "ZA".equalsIgnoreCase(e.getCountry()))
				.filter(e -> za.vula.api.campus.EventMapRules.upcoming(e.getStartDateTime(), e.getEndDateTime(), now))
				.toList();
		Map<UUID, Long> counts = new HashMap<>();
		if (!base.isEmpty()) {
			for (Object[] r : interests.countByEventIds(base.stream().map(Event::getId).toList())) {
				counts.put((UUID) r[0], (Long) r[1]);
			}
		}
		Map<UUID, List<TicketType>> typesByEvent = new HashMap<>();
		java.util.Set<UUID> mine = new java.util.HashSet<>();
		if (!base.isEmpty()) {
			List<UUID> ids = base.stream().map(Event::getId).toList();
			for (TicketType t : types.findByEventIdIn(ids)) {
				typesByEvent.computeIfAbsent(t.getEventId(), k -> new ArrayList<>()).add(t);
			}
			if (viewer != null) mine.addAll(interests.eventIdsForUser(viewer.getId(), ids));
		}
		List<Map<String, Object>> spots = new ArrayList<>();
		Map<String, Map<String, Object>> cities = new java.util.TreeMap<>();
		int exact = 0, approx = 0, unmapped = 0;
		for (Event e : base) {
			var place = za.vula.api.campus.EventMapRules.place(e.getLat(), e.getLng(), e.getCity(), e.getCountry());
			String city = e.getCity() == null ? "" : e.getCity().trim();
			Map<String, Object> c = cities.computeIfAbsent(city, k -> {
				Map<String, Object> row = new java.util.LinkedHashMap<>();
				row.put("city", k);
				row.put("count", 0);
				row.put("exact", 0);
				row.put("approximate", 0);
				double[] centre = za.vula.api.campus.CityCentroids.lookup(k);
				row.put("lat", centre == null ? null : centre[0]);
				row.put("lng", centre == null ? null : centre[1]);
				return row;
			});
			c.put("count", (Integer) c.get("count") + 1);
			if (!place.onMap()) {
				unmapped++;
				continue;
			}
			boolean isExact = za.vula.api.campus.EventMapRules.EXACT.equals(place.precision());
			if (isExact) {
				exact++;
				c.put("exact", (Integer) c.get("exact") + 1);
			} else {
				approx++;
				c.put("approximate", (Integer) c.get("approximate") + 1);
			}
			Map<String, Object> m = new java.util.LinkedHashMap<>();
			m.put("id", e.getId());
			m.put("slug", e.getSlug());
			m.put("title", e.getTitle());
			m.put("city", city);
			m.put("venueName", e.getVenueName());
			m.put("activity", e.getActivity() == null ? "" : e.getActivity());
			m.put("campusOnly", e.isStudentGated());
			m.put("campus", e.getCampus() == null ? "" : e.getCampus());
			m.put("admission", admissionOf(e, typesByEvent.getOrDefault(e.getId(), List.of())));
			m.put("interested", mine.contains(e.getId()));
			m.put("startDateTime", e.getStartDateTime());
			m.put("category", e.getCategory());
			m.put("listingType", e.getListingType());
			m.put("lat", place.lat());
			m.put("lng", place.lng());
			m.put("precision", place.precision());
			m.put("interestedCount", counts.getOrDefault(e.getId(), 0L).intValue());
			spots.add(m);
		}
		Map<String, Object> out = new java.util.LinkedHashMap<>();
		out.put("spots", spots);
		out.put("cities", new ArrayList<>(cities.values()));
		out.put("total", base.size());
		out.put("exact", exact);
		out.put("approximate", approx);
		out.put("unmapped", unmapped);
		return out;
	}

	private static String admissionOf(Event e, List<TicketType> tt) {
		if (za.vula.api.listing.ExternalListing.isExternal(e)) return "external";
		if (tt.isEmpty()) return "paid";
		boolean anyFree = tt.stream().anyMatch(t -> t.getPrice() != null && t.getPrice().signum() == 0);
		boolean anyPaid = tt.stream().anyMatch(t -> t.getPrice() != null && t.getPrice().signum() > 0);
		return anyFree && !anyPaid ? "free" : anyFree ? "free-and-paid" : "paid";
	}

	/** Browse filters, run on the server so phones only download one small page. */
	public record BrowseQuery(String when, java.time.LocalDate from, java.time.LocalDate to, boolean free, boolean students,
			String campus, String city, String category, Double lat, Double lng, Double radiusKm,
			java.math.BigDecimal minPrice, java.math.BigDecimal maxPrice, int page, int size) {
	}

	public Map<String, Object> browse(BrowseQuery f, User viewer, OffsetDateTime now) {
		String scopedCampus = requestedCampus(f.campus(), viewer);
		var win = za.vula.api.browse.BrowseRules.window(f.when(), f.from(), f.to(), now);
		boolean geo = f.radiusKm() != null && za.vula.api.common.GeoRadius.validPoint(f.lat(), f.lng());
		int km = za.vula.api.browse.BrowseRules.snapRadius(f.radiusKm());
		var box = geo ? za.vula.api.common.GeoRadius.box(f.lat(), f.lng(), km) : null;
		List<Event> base = events.findByStatusAndStartDateTimeGreaterThanEqualOrderByStartDateTimeAsc("published", win.start())
				.stream()
				.filter(e -> win.contains(e.getStartDateTime()))
				.filter(e -> canSee(e, viewer))
				.filter(e -> e.getCountry() == null || "ZA".equalsIgnoreCase(e.getCountry()))
				.filter(e -> f.city() == null || f.city().isBlank() || (e.getCity() != null && e.getCity().equalsIgnoreCase(f.city())))
				.filter(e -> f.category() == null || f.category().isBlank() || "all".equals(f.category())
						|| (e.getCategory() != null && e.getCategory().equalsIgnoreCase(f.category())))
				.filter(e -> scopedCampus == null || CampusAccess.belongsTo(e.getCampus(), scopedCampus))
				.toList();
		Map<UUID, List<TicketType>> byEvent = new java.util.HashMap<>();
		if (!base.isEmpty()) {
			for (TicketType t : types.findByEventIdIn(base.stream().map(Event::getId).toList()))
				byEvent.computeIfAbsent(t.getEventId(), k -> new java.util.ArrayList<>()).add(t);
		}
		List<Event> hits = new java.util.ArrayList<>();
		Map<UUID, Double> dist = new java.util.HashMap<>();
		for (Event e : base) {
			List<TicketType> tt = byEvent.getOrDefault(e.getId(), List.of());
			if (f.free() && !za.vula.api.browse.BrowseRules.isFree(tt)) continue;
			if (f.students() && !za.vula.api.browse.BrowseRules.forStudents(e, tt)) continue;
			if (!za.vula.api.browse.BrowseRules.inPriceRange(tt, f.minPrice(), f.maxPrice())) continue;
			if (geo) {
				Double d = za.vula.api.common.GeoRadius.withinOrCity(e.getLat(), e.getLng(), e.getCity(), f.lat(), f.lng(), km, box, f.city());
				if (d == null) continue;
				dist.put(e.getId(), d);
			}
			hits.add(e);
		}
		if (geo) hits.sort(java.util.Comparator.comparingDouble(e -> dist.get(e.getId())));
		int size = f.size();
		int from = Math.min(f.page() * size, hits.size());
		int to = Math.min(from + size, hits.size());
		List<Event> slice = hits.subList(from, to);
		var views = eventViews(slice, false, viewer == null ? null : viewer.getId());
		List<Map<String, Object>> out = new java.util.ArrayList<>();
		for (int i = 0; i < views.size(); i++) {
			Map<String, Object> v = new java.util.LinkedHashMap<>(views.get(i));
			Event e = slice.get(i);
			List<TicketType> tt = byEvent.getOrDefault(e.getId(), List.of());
			v.put("fromPrice", za.vula.api.browse.BrowseRules.fromPrice(tt));
			v.put("studentFriendly", za.vula.api.browse.BrowseRules.forStudents(e, tt));
			if (geo) v.put("distanceKm", dist.get(e.getId()));
			out.add(v);
		}
		Map<String, Object> res = new java.util.LinkedHashMap<>();
		res.put("events", out);
		res.put("total", hits.size());
		res.put("page", f.page());
		res.put("size", size);
		res.put("hasMore", to < hits.size());
		if (geo) res.put("radiusKm", km);
		return res;
	}

	@Transactional
	public Organizer approve(UUID id, boolean ok, String reason) {
		Organizer o = organizers.findById(id).orElseThrow(() -> ApiException.notFound("Organiser not found"));
		o.setStatus(ok ? "approved" : "rejected");
		o.setRejectionReason(ok ? null : reason);
		o.setApprovedAt(ok ? OffsetDateTime.now() : null);
		return organizers.save(o);
	}

	@Transactional
	public Staff addStaff(User user, UUID eventId, Map<String, Object> body) {
		Event e = owned(user, eventId);
		Organizer o = organizers.findByUserId(user.getId()).orElseThrow();
		String phone = Util.normalizePhone(str(body, "phone"));
		String pin = str(body, "pin");
		if (!StaffPin.valid(pin)) {
			throw ApiException.bad("PIN must be 4 to 8 digits");
		}
		// Adding the same phone again updates that scanner (new PIN, gate or role) instead of
		// creating a second row, which used to break staff login for that phone.
		var existing = staffRepo.findAllByEventIdAndPhoneAndActiveTrue(e.getId(), phone);
		Staff s = existing.isEmpty() ? new Staff() : existing.get(0);
		for (int i = 1; i < existing.size(); i++) {
			existing.get(i).setActive(false);
			staffRepo.save(existing.get(i));
		}
		s.setEventId(e.getId());
		s.setOrganizerId(o.getId());
		s.setPhone(phone);
		s.setPinHash(encoder.encode(pin));
		try {
			s.setRole(za.vula.api.phoneless.PhonelessRules.staffRole(body.get("role")));
		} catch (IllegalArgumentException ex) {
			throw ApiException.bad(ex.getMessage());
		}
		s.setGate(body.getOrDefault("gate", "Main").toString());
		s.setValidFrom(e.getStartDateTime().minusHours(4));
		s.setValidUntil(e.getEndDateTime().plusHours(2));
		s.setActive(true);
		users.findByPhone(phone).ifPresent(u -> s.setUserId(u.getId()));
		return staffRepo.save(s);
	}

	public Map<String, Object> staffLogin(String rawPhone, String pin, UUID eventId) {
		String phone = Util.normalizePhone(rawPhone);
		var rows = staffRepo.findAllByEventIdAndPhoneAndActiveTrue(eventId, phone);
		if (rows.isEmpty()) {
			throw ApiException.unauthorized("Staff login failed");
		}
		Staff s = rows.stream().filter(r -> pin != null && encoder.matches(pin, r.getPinHash()))
				.reduce((a, b) -> b).orElseThrow(() -> ApiException.unauthorized("Wrong PIN"));
		Event e = events.findById(eventId).orElseThrow();
		User u = s.getUserId() != null ? users.findById(s.getUserId()).orElse(null) : users.findByPhone(phone).orElse(null);
		UUID uid = u != null ? u.getId() : s.getId();
		String token = jwt.accessToken(uid, s.getRole(), phone,
				Map.of("staffId", s.getId().toString(), "eventId", eventId.toString(), "gate", s.getGate()));
		return Map.of("staffToken", token, "gate", s.getGate(), "role", s.getRole(), "event", eventView(e, false),
				"validUntil", s.getValidUntil());
	}

	public Map<String, Object> eventView(Event e, boolean includeInternal) {
		return eventView(e, includeInternal, null);
	}

	@Transactional
	public Map<String, Object> setInterest(User user, UUID eventId, boolean want) {
		Event e = publicEvent(eventId.toString(), user);
		if (!"published".equals(e.getStatus())) {
			throw ApiException.bad("That event is not open");
		}
		var existing = interests.findByEventIdAndUserId(e.getId(), user.getId());
		boolean already = existing.isPresent();
		if (want && !already) {
			EventInterest row = new EventInterest();
			row.setEventId(e.getId());
			row.setUserId(user.getId());
			interests.save(row);
		} else if (!want && already) {
			interests.delete(existing.get());
		}
		int count = (int) interests.countByEventId(e.getId());
		return Map.of("interestedCount", count, "interested", want);
	}

	public Map<String, Object> eventView(Event e, boolean includeInternal, UUID viewerId) {
		return eventViews(List.of(e), includeInternal, viewerId).get(0);
	}

	public List<Map<String, Object>> eventViews(List<Event> list, boolean includeInternal) {
		return eventViews(list, includeInternal, null);
	}

	/**
	 * Builds views for a whole list with a fixed number of queries (7 at most), however many events there are.
	 * Before this, every event cost its own 5 to 7 queries (N+1 on /events, /organizer/events and the campus feed).
	 */
	public List<Map<String, Object>> eventViews(List<Event> list, boolean includeInternal, UUID viewerId) {
		if (list.isEmpty()) return List.of();
		EventLookups lk = new EventLookups();
		java.util.Set<UUID> ids = new java.util.LinkedHashSet<>();
		java.util.Set<UUID> orgIds = new java.util.LinkedHashSet<>();
		for (Event e : list) {
			if (e.getId() != null) ids.add(e.getId());
			if (e.getOrganizerId() != null) orgIds.add(e.getOrganizerId());
		}
		if (!ids.isEmpty()) {
			for (Object[] r : interests.countByEventIds(ids)) lk.interestCounts.put((UUID) r[0], (Long) r[1]);
			for (Object[] r : tickets.countByEventIdsAndStatus(ids, "valid")) lk.holderCounts.put((UUID) r[0], (Long) r[1]);
			if (viewerId != null) lk.viewerInterested.addAll(interests.eventIdsForUser(viewerId, ids));
			for (TicketType t : types.findByEventIdInAndActiveTrueOrderBySortOrderAsc(ids)) {
				lk.types.computeIfAbsent(t.getEventId(), k -> new ArrayList<>()).add(t);
			}
		}
		if (!orgIds.isEmpty()) {
			for (Organizer o : organizers.findAllById(orgIds)) lk.organizers.put(o.getId(), o);
			if (!lk.organizers.isEmpty()) {
				for (Object[] r : follows.countByOrganizerIds(lk.organizers.keySet())) lk.followerCounts.put((UUID) r[0], (Long) r[1]);
				if (viewerId != null) lk.following.addAll(follows.organizerIdsFollowedBy(viewerId, lk.organizers.keySet()));
			}
		}
		if (series != null) {
			// One query for today's session of every recurring event in the list (Gate picker, feeds).
			java.util.Set<UUID> seriesIds = new java.util.HashSet<>();
			for (Event e : list) if (za.vula.api.attendance.SeriesService.isSeries(e) && e.getId() != null) seriesIds.add(e.getId());
			lk.todaySession.putAll(series.todayFor(seriesIds));
			java.util.Set<UUID> dropInIds = new java.util.HashSet<>();
			for (Event e : list) if (ExternalListing.isDropIn(e) && SeriesService.isSeries(e) && e.getId() != null) dropInIds.add(e.getId());
			lk.nextDropIn.putAll(series.nextFor(dropInIds));
		}
		if (ratings != null) {
			// Two grouped queries for the whole list: event rating and organiser rating badges.
			lk.eventRatings.putAll(ratings.eventSummaries(ids));
			lk.organiserRatings.putAll(ratings.organiserSummaries(orgIds));
		}
		List<Map<String, Object>> out = new ArrayList<>(list.size());
		for (Event e : list) out.add(buildEventView(e, includeInternal, viewerId, lk));
		return out;
	}

	/** Everything eventView needs from other tables, loaded once per list. */
	private static final class EventLookups {
		final Map<UUID, Long> interestCounts = new HashMap<>();
		final Map<UUID, Long> holderCounts = new HashMap<>();
		final java.util.Set<UUID> viewerInterested = new java.util.HashSet<>();
		final Map<UUID, List<TicketType>> types = new HashMap<>();
		final Map<UUID, Organizer> organizers = new HashMap<>();
		final Map<UUID, za.vula.api.ratings.EventRatingService.Summary> eventRatings = new HashMap<>();
		final Map<UUID, za.vula.api.ratings.EventRatingService.Summary> organiserRatings = new HashMap<>();
		final Map<UUID, Long> followerCounts = new HashMap<>();
		final java.util.Set<UUID> following = new java.util.HashSet<>();
		final Map<UUID, za.vula.api.domain.EventSession> todaySession = new HashMap<>();
		final Map<UUID, za.vula.api.domain.EventSession> nextDropIn = new HashMap<>();
	}

	private za.vula.api.attendance.SeriesService series;
	private za.vula.api.media.MediaService media;

	@org.springframework.beans.factory.annotation.Autowired(required = false)
	void setMedia(za.vula.api.media.MediaService media) {
		this.media = media;
	}

	@org.springframework.beans.factory.annotation.Autowired(required = false)
	void setSeries(za.vula.api.attendance.SeriesService series) {
		this.series = series;
	}

	private Map<String, Object> buildEventView(Event e, boolean includeInternal, UUID viewerId, EventLookups lk) {
		Map<String, Object> m = new HashMap<>();
		m.put("id", e.getId());
		m.put("title", e.getTitle());
		var evRating = lk.eventRatings.getOrDefault(e.getId(), za.vula.api.ratings.EventRatingService.Summary.NONE);
		m.put("averageRating", evRating.average());
		m.put("ratingCount", evRating.count());
		m.put("slug", e.getSlug());
		m.put("description", e.getDescription());
		m.put("category", e.getCategory());
		m.put("bannerImageUrl", e.getBannerImageUrl());
		// Share previews: bumps whenever the poster (or anything else) changes, so crawlers re-fetch.
		m.put("posterVersion", e.getUpdatedAt() == null ? null : e.getUpdatedAt().toEpochSecond());
		var next = includeInternal || lk == null ? null : lk.nextDropIn.get(e.getId());
		m.put("startDateTime", next == null ? e.getStartDateTime() : next.getStartsAt());
		m.put("endDateTime", next == null ? e.getEndDateTime() : next.getEndsAt());
		m.put("venueName", e.getVenueName());
		m.put("venueAddress", e.getVenueAddress());
		m.put("city", e.getCity());
		m.put("lat", e.getLat());
		m.put("lng", e.getLng());
		m.put("geoSource", e.getGeoSource());
		m.put("latitude", e.getLat());
		m.put("longitude", e.getLng());
		m.put("mapsUrl", e.getMapsUrl());
		m.put("ageRestriction", e.getAgeRestriction());
		m.put("status", e.getStatus());
		m.put("totalCapacity", e.getTotalCapacity());
		m.put("soldOut", e.isSoldOut());
		m.put("feeAbsorbed", e.isFeeAbsorbed());
		m.put("refundPolicy", e.getRefundPolicy());
		m.put("country", e.getCountry() == null ? "ZA" : e.getCountry());
		m.put("currency", e.getCurrency() == null ? "ZAR" : e.getCurrency());
		m.put("community", e.getCommunity() == null ? "" : e.getCommunity());
		m.put("campus", e.getCampus() == null ? "" : e.getCampus());
		m.put("venueSlug", e.getVenueSlug() == null ? "" : e.getVenueSlug());
		m.put("musicRights", e.isMusicRights());
		m.put("studentGated", e.isStudentGated());
		m.put("attendanceRegister", e.isAttendanceRegister());
		m.put("selfCheckin", e.getSelfCheckin());
		m.put("selfCheckinAllowed", za.vula.api.attendance.AttendanceRules.selfCheckInAllowed(e.getSelfCheckin(),
				za.vula.api.attendance.AttendanceRules.paid(lk == null ? List.of() : lk.types.getOrDefault(e.getId(), List.of()).stream().map(TicketType::getPrice).toList())));
		m.put("repeatRule", e.getRepeatRule());
		var today = lk == null ? null : lk.todaySession.get(e.getId());
		m.put("todaySession", today == null ? null : za.vula.api.attendance.SeriesService.sessionView(today));
		m.put("repeatUntil", e.getRepeatUntil() == null ? null : e.getRepeatUntil().toString());
		m.put("activity", e.getActivity() == null ? "" : e.getActivity());
		m.put("audience", e.isStudentGated() ? "campus" : "everyone");
		m.put("queueEnabled", e.isQueueEnabled());
		m.put("bigOnsale", e.isBigOnsale());
		m.put("onsaleAt", e.getOnsaleAt());
		m.put("roomOpensAt", e.getOnsaleAt() == null ? null : za.vula.api.onsale.OnSaleRules.roomOpensAt(e.getOnsaleAt(), e.getRoomOpensMinutes()));
		m.put("queueStartsAt", e.getQueueStartsAt());
		m.put("queueBatchSize", e.getQueueBatchSize());
		m.put("queueBatchSeconds", e.getQueueBatchSeconds());
		m.put("sealHoursBefore", e.getSealHoursBefore());
		int interestedCount = e.getId() == null ? 0 : lk.interestCounts.getOrDefault(e.getId(), 0L).intValue();
		m.put("interestedCount", interestedCount);
		m.put("holdersCount", e.getId() == null ? 0 : lk.holderCounts.getOrDefault(e.getId(), 0L));
		if (viewerId != null) {
			m.put("interested", lk.viewerInterested.contains(e.getId()));
		}
		List<Map<String, Object>> tix = new ArrayList<>();
		for (TicketType t : lk.types.getOrDefault(e.getId(), List.of())) {
			Map<String, Object> tv = new HashMap<>();
			tv.put("id", t.getId());
			tv.put("name", t.getName());
			OffsetDateTime priceAt = OffsetDateTime.now();
			boolean onSale = SaleRules.active(t, priceAt);
			tv.put("price", SaleRules.price(t, priceAt));
			tv.put("basePrice", t.getPrice());
			tv.put("onSale", onSale);
			if (onSale) {
				tv.put("wasPrice", t.getPrice());
				tv.put("saleEndsAt", t.getSaleEndsAt());
				if (t.getSaleCap() != null) tv.put("saleLeft", Math.max(0, t.getSaleCap() - t.getSaleUsed()));
			}
			tv.put("quantityTotal", t.getQuantityTotal());
			tv.put("quantityAvailable", t.getQuantityAvailable());
			tv.put("quantitySold", t.getQuantitySold());
			tv.put("description", t.getDescription());
			tv.put("maxPerOrder", t.getMaxPerOrder());
			tv.put("soldOut", t.getQuantityAvailable() <= 0);
			tv.put("studentOnly", t.isStudentOnly());
			if (includeInternal) {
				tv.put("quantityHeld", t.getQuantityHeld());
				tv.put("sale", t.getSaleType() == null ? null : SaleService.view(t, priceAt));
			}
			tix.add(tv);
		}
		boolean external = za.vula.api.listing.ExternalListing.isExternal(e);
		m.put("listingType", external ? "external" : ExternalListing.isDropIn(e) ? ExternalListing.DROP_IN : "azantix");
		m.put("externalTicketUrl", external ? e.getExternalTicketUrl() : null);
		m.put("externalTicketLabel", external ? za.vula.api.listing.ExternalListing.labelOrDefault(e) : null);
		m.put("externalSourceNote", external ? e.getExternalSourceNote() : null);
		m.put("ticketTypes", external || ExternalListing.isDropIn(e) ? List.of() : tix);
		java.util.Optional.ofNullable(e.getOrganizerId() == null ? null : lk.organizers.get(e.getOrganizerId())).ifPresent(o -> {
			Map<String, Object> org = new HashMap<>();
			org.put("id", o.getId());
			org.put("businessName", o.getBusinessName());
			org.put("slug", o.getSlug() == null ? "" : o.getSlug());
			org.put("followerCount", lk.followerCounts.getOrDefault(o.getId(), 0L));
			var orgRating = lk.organiserRatings.getOrDefault(o.getId(), za.vula.api.ratings.EventRatingService.Summary.NONE);
			org.put("organiserAverageRating", orgRating.average());
			org.put("organiserRatingCount", orgRating.count());
			org.put("isVerified", o.isVerified());
			if (viewerId != null) {
				org.put("following", lk.following.contains(o.getId()));
			}
			m.put("organizer", org);
		});
		return m;
	}

	private void applyEvent(Event e, Map<String, Object> body) {
		if (body.containsKey("title")) e.setTitle(req(body, "title"));
		if (body.containsKey("description")) e.setDescription(req(body, "description"));
		if (body.containsKey("category")) e.setCategory(req(body, "category"));
		if (body.containsKey("bannerImageUrl")) e.setBannerImageUrl(za.vula.api.media.GalleryRules.bannerLink(optional(body, "bannerImageUrl")));
		if (body.containsKey("startDateTime")) e.setStartDateTime(OffsetDateTime.parse(req(body, "startDateTime")));
		if (body.containsKey("endDateTime")) e.setEndDateTime(OffsetDateTime.parse(req(body, "endDateTime")));
		if (body.containsKey("venueName")) e.setVenueName(req(body, "venueName"));
		if (body.containsKey("venueAddress")) e.setVenueAddress(req(body, "venueAddress"));
		if (body.containsKey("city")) e.setCity(req(body, "city"));
		// GPS pins: accept the existing lat/lng names and the latitude/longitude aliases.
		Object latIn = body.get("lat") != null ? body.get("lat") : body.get("latitude");
		Object lngIn = body.get("lng") != null ? body.get("lng") : body.get("longitude");
		if (Boolean.TRUE.equals(body.get("clearLocation")) || "true".equals(String.valueOf(body.get("clearLocation")))) {
			e.setLat(null);
			e.setLng(null);
			e.setMapsUrl(null);
			e.setGeoSource(null);
			e.setGeoNote(null);
		} else if (latIn != null || lngIn != null) {
			if (latIn == null || lngIn == null) {
				throw ApiException.bad("Drop one pin for the place");
			}
			try {
				double[] pin = za.vula.api.campus.VenuePin.place(Double.parseDouble(latIn.toString()),
						Double.parseDouble(lngIn.toString()));
				e.setLat(new BigDecimal(Double.toString(pin[0])));
				e.setLng(new BigDecimal(Double.toString(pin[1])));
				e.setGeoSource("pin");
				e.setGeoNote(null);
			} catch (IllegalArgumentException ex) {
				throw ApiException.bad("Drop one pin for the place");
			}
		}
		if (body.containsKey("mapsUrl") && !Boolean.TRUE.equals(body.get("clearLocation"))) {
			Object mu = body.get("mapsUrl");
			e.setMapsUrl(za.vula.api.common.MapsLocationRules.cleanMapsUrl(mu == null ? null : mu.toString()));
		}
		if (body.containsKey("ageRestriction")) e.setAgeRestriction(optional(body, "ageRestriction"));
		if (body.containsKey("feeAbsorbed")) e.setFeeAbsorbed(Boolean.parseBoolean(body.get("feeAbsorbed").toString()));
		if (body.containsKey("refundPolicy")) e.setRefundPolicy(optional(body, "refundPolicy"));
		if (body.containsKey("country")) e.setCountry(optional(body, "country"));
		if (body.containsKey("currency")) e.setCurrency(optional(body, "currency"));
		if (body.containsKey("community")) e.setCommunity(optional(body, "community"));
		if (body.containsKey("campus")) e.setCampus(optional(body, "campus"));
		if (body.containsKey("venueSlug")) e.setVenueSlug(optional(body, "venueSlug"));
		if (body.containsKey("musicRights")) e.setMusicRights(Boolean.parseBoolean(body.get("musicRights").toString()));
		if (body.containsKey("studentGated")) e.setStudentGated(Boolean.parseBoolean(body.get("studentGated").toString()));
		if (body.containsKey("selfCheckin")) e.setSelfCheckin(body.get("selfCheckin") == null ? null : Boolean.parseBoolean(body.get("selfCheckin").toString()));
		if (body.containsKey("attendanceRegister")) e.setAttendanceRegister(Boolean.parseBoolean(body.get("attendanceRegister").toString()));
		if (body.containsKey("attendanceRadiusM") && body.get("attendanceRadiusM") != null) {
			e.setAttendanceRadiusM(za.vula.api.attendance.AttendanceRules.clampRadius(Integer.parseInt(body.get("attendanceRadiusM").toString())));
		}
		if (body.containsKey("audience") && optional(body, "audience") != null) {
			String audience = optional(body, "audience");
			e.setStudentGated(audience != null && (audience.equalsIgnoreCase("campus") || audience.equalsIgnoreCase("campus-only")
					|| audience.equalsIgnoreCase("students")));
		}
		if (body.containsKey("activity")) {
			String activity = optional(body, "activity");
			if (activity != null && !activity.isBlank() && !ActivityMatch.known(activity)) {
				throw ApiException.bad("Pick a known activity");
			}
			e.setActivity(activity == null || activity.isBlank() ? null : activity.trim().toLowerCase());
		}
		if (body.containsKey("country") && !body.containsKey("currency")) {
			e.setCurrency(PaymentRails.currency(e.getCountry()));
		}
		if (body.containsKey("listingType")) e.setListingType(ExternalListing.type(opt(body, "listingType")));
		if (body.containsKey("externalTicketUrl")) e.setExternalTicketUrl(za.vula.api.listing.ExternalListing.url(opt(body, "externalTicketUrl")));
		if (body.containsKey("externalTicketLabel")) e.setExternalTicketLabel(za.vula.api.listing.ExternalListing.label(opt(body, "externalTicketLabel")));
		if (body.containsKey("externalSourceNote")) e.setExternalSourceNote(za.vula.api.listing.ExternalListing.note(opt(body, "externalSourceNote")));
		if (ExternalListing.isDropIn(e)) {
			if (e.getExternalTicketUrl() != null) throw ApiException.bad("Drop-in activities cannot have an external ticket link");
			e.setAttendanceRegister(false);
			e.setSelfCheckin(false);
		}
		if (za.vula.api.listing.ExternalListing.isExternal(e) && e.getExternalTicketUrl() == null) {
			throw ApiException.bad("Add the official ticket link that starts with https://");
		}
		if (e.getTitle() == null) throw ApiException.bad("Title is required");
		if (!e.isStudentGated() && optional(body, "audience") != null && !body.containsKey("campus")) {
			// The web omits campus for Everyone events; drop any campus left from a previous students-only setting.
			e.setCampus(null);
		}
		if (body.containsKey("audience") || body.containsKey("studentGated") || body.containsKey("campus")) {
			requireCampusForStudents(e);
		}
		if (e.getStartDateTime() != null && e.getEndDateTime() != null && !e.getEndDateTime().isAfter(e.getStartDateTime())) {
			throw ApiException.bad("End time must be after start time");
		}
	}

	private String requestedCampus(String requested, User viewer) {
		if (requested == null || requested.isBlank()) return null;
		if (!CampusAccess.allowsDiscovery(requested, viewer != null && viewer.isCampusVerified(),
				viewer == null ? null : viewer.getCampus())) {
			throw ApiException.forbidden("Campus discovery is available only for your verified university");
		}
		return viewer.getCampus().trim();
	}

	private boolean canSee(Event e, User viewer) {
		return CampusAccess.visible(e.isStudentGated(), e.getCampus(),
				viewer != null && viewer.isCampusVerified(), viewer == null ? null : viewer.getCampus());
	}

	@SuppressWarnings("unchecked")
	private void saveTypes(Event e, Map<String, Object> body) {
		Object raw = body.get("ticketTypes");
		if (!(raw instanceof List<?> list)) {
			return;
		}
		if (ExternalListing.isDropIn(e) && !list.isEmpty()) {
			throw ApiException.bad("Drop-in activities must not have tickets");
		}
		if (za.vula.api.listing.ExternalListing.isExternal(e) && !list.isEmpty()) {
			throw ApiException.bad("Tickets for this event are sold elsewhere, so it can't have Azantix ticket types");
		}
		int order = 0;
		for (Object item : list) {
			Map<String, Object> t = (Map<String, Object>) item;
			TicketType tt = new TicketType();
			if (t.get("id") != null) {
				TicketType found = types.findById(UUID.fromString(t.get("id").toString())).orElse(null);
				if (found != null && !e.getId().equals(found.getEventId())) {
					throw ApiException.forbidden("That ticket type belongs to another event");
				}
				if (found != null) tt = found;
			} else {
				tt.setEventId(e.getId());
				tt.setQuantityHeld(0);
				tt.setQuantitySold(0);
			}
			boolean existing = tt.getId() != null;
			tt.setEventId(e.getId());
			tt.setSortOrder(order++);
			TicketTypeRules.apply(tt, t, existing);
			types.save(tt);
		}
	}

	/** Switching to an external listing: only allowed before anyone holds or bought an Azantix ticket. */
	private void retireTicketTypes(Event e) {
		List<TicketType> all = types.findByEventIdOrderBySortOrderAsc(e.getId());
		if (all.stream().anyMatch(t -> t.getQuantitySold() > 0 || t.getQuantityHeld() > 0)) {
			throw ApiException.conflict("People already have Azantix tickets for this event, so it can't become an external listing");
		}
		for (TicketType t : all) {
			if (t.isActive()) {
				t.setActive(false);
				types.save(t);
			}
		}
	}

	private void refreshCapacity(Event e) {
		int cap = types.findByEventIdAndActiveTrueOrderBySortOrderAsc(e.getId()).stream().mapToInt(TicketType::getQuantityTotal).sum();
		e.setTotalCapacity(cap);
		boolean soldOut = !ExternalListing.isDropIn(e) && !ExternalListing.isExternal(e) && types.findByEventIdAndActiveTrueOrderBySortOrderAsc(e.getId()).stream()
				.allMatch(t -> t.getQuantityAvailable() <= 0);
		e.setSoldOut(soldOut);
	}

	private String req(Map<String, Object> body, String key) {
		Object v = body.get(key);
		if (v == null || v.toString().isBlank()) {
			throw ApiException.bad(key + " is required");
		}
		return v.toString().trim();
	}

	/** Optional field: a missing, null or blank value means null. */
	private String optional(Map<String, Object> body, String key) {
		Object v = body.get(key);
		if (v == null) return null;
		String text = v.toString().trim();
		return text.isEmpty() ? null : text;
	}

	private static void requireCampusForStudents(Event e) {
		if (e.isStudentGated() && (e.getCampus() == null || e.getCampus().isBlank())) {
			throw ApiException.bad("Pick the campus for a students-only event");
		}
	}

	private String opt(Map<String, Object> body, String key) {
		Object v = body.get(key);
		return v == null ? null : v.toString().trim();
	}

	private String str(Map<String, Object> body, String key) {
		return req(body, key);
	}

	public OrganizerRepo organizers() {
		return organizers;
	}

	public EventRepo events() {
		return events;
	}

	public StaffRepo staff() {
		return staffRepo;
	}

	public PayoutRepo payouts() {
		return payouts;
	}

	public TicketTypeRepo types() {
		return types;
	}
}

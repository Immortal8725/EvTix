package za.vula.api.web;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;
import za.vula.api.domain.Order;
import za.vula.api.domain.Organizer;
import za.vula.api.domain.Ticket;
import za.vula.api.domain.User;
import za.vula.api.payments.PaymentGateway;
import za.vula.api.repo.NotificationRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.AccessPolicy;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;
import za.vula.api.service.CatalogService;
import za.vula.api.service.CommerceService;
import za.vula.api.service.GrowthService;
import za.vula.api.service.ScanService;

@RestController
@RequestMapping("/api/v1")
public class ApiController {
	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.phoneless.PhonelessService phoneless;

	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.ops.OpsMetrics opsMetrics;
	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.ops.SurgeGuard surgeGuard;
	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.privacy.ConsentService consentService;
	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.onsale.BotGuard botGuard;
	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.repo.EventRepo catalogEvents;

	private final AuthService auth;
	private final CatalogService catalog;
	private final CommerceService commerce;
	private final ScanService scan;
	private final GrowthService growth;
	private final PaymentGateway payments;
	private final UserRepo users;
	private final NotificationRepo notifications;

	public ApiController(AuthService auth, CatalogService catalog, CommerceService commerce, ScanService scan,
			GrowthService growth, PaymentGateway payments, UserRepo users, NotificationRepo notifications) {
		this.auth = auth;
		this.catalog = catalog;
		this.commerce = commerce;
		this.scan = scan;
		this.growth = growth;
		this.payments = payments;
		this.users = users;
		this.notifications = notifications;
	}

	@GetMapping("/health")
	public Map<String, Object> health() {
		return Map.of("ok", true, "service", "vula-api");
	}

	@PostMapping("/auth/otp/request")
	public Map<String, Object> otp(@RequestBody Map<String, Object> body) {
		return auth.requestOtp(String.valueOf(body.get("phone")));
	}

	@PostMapping("/auth/otp/verify")
	public Map<String, Object> verify(@RequestBody Map<String, Object> body) {
		return auth.verify(
				String.valueOf(body.get("phone")),
				String.valueOf(body.get("otp")),
				str(body, "firstName"),
				str(body, "lastName"),
				str(body, "email"),
				str(body, "province"),
				str(body, "referralCode"));
	}

	@PostMapping("/auth/passcode/login")
	public Map<String, Object> passcodeLogin(@RequestBody Map<String, Object> body) {
		return auth.passcodeLogin(String.valueOf(body.get("phone")), str(body, "passcode"));
	}

	@PostMapping("/auth/refresh")
	public Map<String, Object> refresh(@RequestBody Map<String, Object> body) {
		return auth.refresh(String.valueOf(body.get("refreshToken")));
	}

	@PostMapping("/users/register")
	public Map<String, Object> register(@RequestBody Map<String, Object> body) {
		return auth.register(current(), str(body, "fullName"), str(body, "email"), str(body, "idNumber"));
	}

	@PutMapping("/users/passcode")
	public Map<String, Object> passcode(@RequestBody Map<String, Object> body) {
		return auth.setPasscode(current(), str(body, "passcode"));
	}

	@PostMapping("/users/role")
	public Map<String, Object> switchRole(@RequestBody Map<String, Object> body) {
		return auth.switchRole(current(), str(body, "role"));
	}

	@PostMapping("/users/role-requests")
	public Map<String, Object> requestRole(@RequestBody Map<String, Object> body) {
		return roleService.request(current(), str(body, "role"), str(body, "note"));
	}

	@GetMapping("/users/role-requests")
	public Map<String, Object> myRoleRequests() {
		return Map.of("requests", roleService.myRequests(current()));
	}

	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.service.RoleService roleService;

	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.applications.ApplicationsService applications;

	/** The caller's own organiser application and role requests, with the reason when declined. */
	@GetMapping("/users/applications")
	public Map<String, Object> myApplications() {
		return applications.mine(current());
	}

	@GetMapping("/users/me")
	public Map<String, Object> me() {
		return auth.userView(current());
	}

	@PutMapping("/users/profile")
	public Map<String, Object> profile(@RequestBody Map<String, Object> body) {
		return auth.updateProfile(current(), str(body, "firstName"), str(body, "lastName"), str(body, "email"),
				str(body, "province"), str(body, "city"), str(body, "affiliations"),
				body.get("whatsappOptIn") == null ? null : Boolean.parseBoolean(body.get("whatsappOptIn").toString()),
				body.get("cityNotices") == null ? null : Boolean.parseBoolean(body.get("cityNotices").toString()));
	}

	public Map<String, Object> events(String city, String category, String q, String country, String campus,
			String community, Double lat, Double lng, Double radiusKm) {
		return events(city, category, q, country, campus, community, lat, lng, radiusKm, false, null);
	}

	@GetMapping("/events")
	public Map<String, Object> events(@RequestParam(required = false) String city,
			@RequestParam(required = false) String category, @RequestParam(required = false) String q,
			@RequestParam(required = false) String country, @RequestParam(required = false) String campus,
			@RequestParam(required = false) String community, @RequestParam(required = false) Double lat,
			@RequestParam(required = false) Double lng, @RequestParam(required = false) Double radiusKm,
			@RequestParam(required = false, defaultValue = "false") boolean includeNearby,
			@RequestParam(required = false) Integer minResults) {
		User viewer = viewer();
		UUID viewerId = viewer == null ? null : viewer.getId();
		if (radiusKm != null) {
			Double cLat = lat, cLng = lng;
			if (!za.vula.api.common.GeoRadius.validPoint(cLat, cLng)) {
				double[] fallback = za.vula.api.campus.CityCentroids.lookup(city);
				if (fallback == null) throw ApiException.bad("Send lat and lng with radiusKm");
				cLat = fallback[0];
				cLng = fallback[1];
			}
			// Don't hard-filter by city before radius matching so nearby towns inside the radius are included.
			var events = catalog.published(null, category, q, country, campus, community, viewer);
			double km = za.vula.api.common.GeoRadius.clampKm(radiusKm);
			var box = za.vula.api.common.GeoRadius.box(cLat, cLng, km);
			List<Event> inside = new java.util.ArrayList<>();
			List<Double> dist = new java.util.ArrayList<>();
			List<Event> outside = new java.util.ArrayList<>();
			for (var e : events) {
				Double d = za.vula.api.common.GeoRadius.withinOrCity(e.getLat(), e.getLng(), e.getCity(), cLat, cLng, km, box, city);
				if (d != null) {
					inside.add(e);
					dist.add(d);
				} else if (includeNearby) {
					outside.add(e);
				}
			}
			var views = catalog.eventViews(inside, false, viewerId);
			List<Map<String, Object>> near = new java.util.ArrayList<>();
			for (int i = 0; i < views.size(); i++) {
				Map<String, Object> view = new java.util.LinkedHashMap<>(views.get(i));
				view.put("distanceKm", dist.get(i));
				near.add(view);
			}
			near.sort(java.util.Comparator.comparingDouble(m -> (Double) m.get("distanceKm")));
			Map<String, Object> res = new java.util.LinkedHashMap<>();
			res.put("events", near);
			res.put("total", near.size());
			res.put("radiusKm", km);
			if (includeNearby) {
				int threshold = minResults == null ? 6 : Math.max(1, Math.min(20, minResults));
				List<Map<String, Object>> nearbyList = new java.util.ArrayList<>();
				if (near.size() < threshold && !outside.isEmpty()) {
					List<Event> withDist = new java.util.ArrayList<>();
					List<Double> outDist = new java.util.ArrayList<>();
					for (var e : outside) {
						Double d = za.vula.api.common.GeoRadius.distanceOrCity(e.getLat(), e.getLng(), e.getCity(), cLat, cLng);
						if (d == null) continue;
						withDist.add(e);
						outDist.add(d);
					}
					List<Integer> order = new java.util.ArrayList<>();
					for (int i = 0; i < withDist.size(); i++) order.add(i);
					order.sort(java.util.Comparator.comparingDouble(outDist::get));
					int cap = Math.min(order.size(), 24);
					List<Event> picked = new java.util.ArrayList<>(cap);
					List<Double> pickedDist = new java.util.ArrayList<>(cap);
					for (int i = 0; i < cap; i++) {
						int idx = order.get(i);
						picked.add(withDist.get(idx));
						pickedDist.add(outDist.get(idx));
					}
					var outViews = catalog.eventViews(picked, false, viewerId);
					for (int i = 0; i < outViews.size(); i++) {
						Map<String, Object> view = new java.util.LinkedHashMap<>(outViews.get(i));
						view.put("distanceKm", pickedDist.get(i));
						nearbyList.add(view);
					}
				}
				res.put("nearbyEvents", nearbyList);
			}
			return res;
		}
		var events = catalog.published(city, category, q, country, campus, community, viewer);
		var list = catalog.eventViews(events, false, viewerId);
		return Map.of("events", list, "total", list.size());
	}

	/**
	 * Browse page: every filter runs on the server and the answer is one small page. The plain first page (no filters)
	 * is cacheable for a minute so phones and the CDN can share it. campus=mine uses the viewer's verified campus.
	 */
	@GetMapping("/events/browse")
	public org.springframework.http.ResponseEntity<Map<String, Object>> browse(@RequestParam(required = false) String when,
			@RequestParam(required = false) String from, @RequestParam(required = false) String to,
			@RequestParam(required = false) Boolean free, @RequestParam(required = false) Boolean students,
			@RequestParam(required = false) String campus, @RequestParam(required = false) String city,
			@RequestParam(required = false) String category, @RequestParam(required = false) Double lat,
			@RequestParam(required = false) Double lng, @RequestParam(required = false) Double radiusKm,
			@RequestParam(required = false) java.math.BigDecimal minPrice,
			@RequestParam(required = false) java.math.BigDecimal maxPrice, @RequestParam(required = false) Integer page,
			@RequestParam(required = false) Integer size) {
		User viewer = viewer();
		java.time.LocalDate dFrom, dTo;
		try {
			dFrom = from == null || from.isBlank() ? null : java.time.LocalDate.parse(from);
			dTo = to == null || to.isBlank() ? null : java.time.LocalDate.parse(to);
		} catch (java.time.format.DateTimeParseException ex) {
			throw ApiException.bad("Dates must look like 2026-11-07");
		}
		if (dFrom != null && dTo != null && dTo.isBefore(dFrom)) throw ApiException.bad("The end date is before the start date");
		if (radiusKm != null && !za.vula.api.common.GeoRadius.validPoint(lat, lng))
			throw ApiException.bad("Send lat and lng with radiusKm");
		int p = page == null || page < 0 ? 0 : page;
		int sz = za.vula.api.browse.BrowseRules.pageSize(size);
		var q = new CatalogService.BrowseQuery(when, dFrom, dTo, Boolean.TRUE.equals(free), Boolean.TRUE.equals(students),
				campus, city, category, lat, lng, radiusKm, minPrice, maxPrice, p, sz);
		var body = catalog.browse(q, viewer, java.time.OffsetDateTime.now());
		boolean plain = when == null && dFrom == null && dTo == null && free == null && students == null && campus == null
				&& city == null && (category == null || "all".equals(category)) && radiusKm == null && minPrice == null
				&& maxPrice == null && p == 0 && viewer == null;
		var cc = plain ? org.springframework.http.CacheControl.maxAge(java.time.Duration.ofSeconds(60)).cachePublic()
				: org.springframework.http.CacheControl.noStore();
		return org.springframework.http.ResponseEntity.ok().cacheControl(cc).body(body);
	}

	/**
	 * All-locations map: every upcoming published event the viewer may see, one small row each, with the point used
	 * for the pin and the heat. Public and read-only. The plain anonymous answer is cacheable for a minute.
	 */
	@GetMapping("/events/map")
	public org.springframework.http.ResponseEntity<Map<String, Object>> eventMap() {
		User viewer = viewer();
		var body = catalog.mapSpots(viewer, java.time.OffsetDateTime.now());
		var cc = viewer == null && !((List<?>) body.get("spots")).isEmpty()
				? org.springframework.http.CacheControl.maxAge(java.time.Duration.ofSeconds(60)).cachePublic()
				: org.springframework.http.CacheControl.noStore();
		return org.springframework.http.ResponseEntity.ok().cacheControl(cc).body(body);
	}

	/** Home-page hero carousel: up to 5 slides, featured first. Same batched views as /events (no N+1). */
	@GetMapping("/events/hero")
	public Map<String, Object> hero() {
		User viewer = viewer();
		var now = java.time.OffsetDateTime.now();
		var picked = za.vula.api.hero.HeroPicker.pick(catalog.published(null, null, null, "ZA", null, null, viewer), now);
		List<Map<String, Object>> views = new java.util.ArrayList<>();
		var raw = catalog.eventViews(picked, false, viewer == null ? null : viewer.getId());
		for (int i = 0; i < raw.size(); i++) {
			Map<String, Object> v = new java.util.LinkedHashMap<>(raw.get(i));
			v.put("featured", za.vula.api.hero.HeroPicker.isFeaturedNow(picked.get(i), now));
			views.add(v);
		}
		return Map.of("events", views);
	}

	@GetMapping("/events/{slug}")
	public org.springframework.http.ResponseEntity<Map<String, Object>> event(@PathVariable String slug) {
		User viewer = viewer();
		var event = catalog.publicEvent(slug, viewer);
		var result = catalog.eventView(event, false, viewer == null ? null : viewer.getId());
		return org.springframework.http.ResponseEntity.ok().varyBy("Authorization")
				.cacheControl(org.springframework.http.CacheControl.noStore()).body(result);
	}

	@PostMapping("/events/{id}/interest")
	public Map<String, Object> interest(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
		boolean want = body == null || body.get("interested") == null
				|| Boolean.parseBoolean(body.get("interested").toString());
		return catalog.setInterest(current(), id, want);
	}

	@PostMapping("/organizers/apply")
	public Organizer apply(@RequestBody Map<String, Object> body) {
		return catalog.apply(current(), body);
	}

	@GetMapping("/organizers/me")
	public Organizer orgMe() {
		return catalog.organizers().findByUserId(current().getId())
				.orElseThrow(() -> ApiException.notFound("No organiser profile"));
	}

	@PostMapping("/events")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> create(@RequestBody Map<String, Object> body) {
		Event e = catalog.createEvent(current(), body);
		return catalog.eventView(e, true);
	}

	@PutMapping("/events/{id}")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> update(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return catalog.eventView(catalog.updateEvent(current(), id, body), true);
	}

	@PutMapping("/events/{id}/publish")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> publish(@PathVariable UUID id) {
		return catalog.eventView(catalog.publish(current(), id), true);
	}

	@PostMapping("/orders")
	@SuppressWarnings("unchecked")
	public Map<String, Object> order(@RequestBody Map<String, Object> body, jakarta.servlet.http.HttpServletRequest req) {
		UUID eventId = UUID.fromString(body.get("eventId").toString());
		List<Map<String, Object>> items = (List<Map<String, Object>>) body.get("items");
		User buyer = current();
		botGuard.check(catalogEvents.findById(eventId).orElse(null), buyer.getId(), req, false);
		surgeGuard.guard(eventId);
		Map<String, Object> order = opsMetrics.timeCheckout(() -> commerce.createOrder(buyer, eventId, items, null, str(body, "trackingCode")));
		if (body.get("marketingOptIn") != null) {
			catalogEvents.findById(eventId).ifPresent(ev -> consentService.fromCheckout(buyer, ev.getOrganizerId(),
					Boolean.parseBoolean(body.get("marketingOptIn").toString())));
		}
		return order;
	}

	/**
	 * Guest checkout for small events: phone + one-time code at payment. The code is checked like a normal sign-in,
	 * the account is created in the background if it is new, and the order is placed in one step. High-demand and
	 * campus-only events refuse this and need a full sign-in (enforced here, not only in the web app).
	 */
	@PostMapping("/auth/guest-order")
	@SuppressWarnings("unchecked")
	public Map<String, Object> guestOrder(@RequestBody Map<String, Object> body, jakarta.servlet.http.HttpServletRequest req) {
		Object rawEvent = body.get("eventId");
		if (rawEvent == null || body.get("items") == null) {
			throw ApiException.bad("Choose your tickets first");
		}
		UUID eventId = UUID.fromString(rawEvent.toString());
		za.vula.api.domain.Event event = catalogEvents.findById(eventId).orElse(null);
		String refusal = za.vula.api.service.GuestCheckoutPolicy.refusal(event);
		if (refusal != null) {
			throw ApiException.forbidden(refusal);
		}
		String phone = String.valueOf(body.get("phone"));
		Map<String, Object> session = auth.verify(phone, String.valueOf(body.get("otp")), str(body, "firstName"), null, null, null, null);
		User buyer = users.findByPhone(za.vula.api.common.Util.normalizePhone(phone))
				.orElseThrow(() -> ApiException.unauthorized("Sign in to continue"));
		List<Map<String, Object>> items = (List<Map<String, Object>>) body.get("items");
		botGuard.check(event, buyer.getId(), req, false);
		surgeGuard.guard(eventId);
		Map<String, Object> order = opsMetrics.timeCheckout(() -> commerce.createOrder(buyer, eventId, items, null, str(body, "trackingCode")));
		Map<String, Object> out = new java.util.LinkedHashMap<>(session);
		out.put("order", order);
		return out;
	}

	@GetMapping("/orders/my")
	public Map<String, Object> myOrders() {
		User u = current();
		var list = commerce.orderViews(commerce.orders().findByUserIdOrderByCreatedAtDesc(u.getId()), u);
		return Map.of("orders", list);
	}

	@GetMapping("/orders/{id}")
	public Map<String, Object> getOrder(@PathVariable UUID id) {
		Order o = commerce.orders().findById(id).orElseThrow(() -> ApiException.notFound("Order not found"));
		User u = current();
		if (!o.getUserId().equals(u.getId()) && !AccessPolicy.isAdmin(u.getRole())) {
			throw ApiException.forbidden("Not your order");
		}
		return commerce.orderView(o, u);
	}

	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.trust.TrustService trustRules;

	@PostMapping("/orders/{id}/pay")
	public Map<String, Object> pay(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		User me = current();
		trustRules.requireAnswered(me, id);
		return commerce.pay(me, id, body.getOrDefault("paymentMethod", "eft").toString());
	}

	@PostMapping("/orders/{id}/claim")
	public Map<String, Object> claim(@PathVariable UUID id) {
		User me = current();
		trustRules.requireAnswered(me, id);
		return commerce.claim(me, id);
	}

	@PostMapping("/payments/demo/complete")
	public Map<String, Object> demoPay(@RequestBody Map<String, Object> body) {
		return payments.demoComplete(body);
	}

	@GetMapping("/tickets/my")
	public Map<String, Object> myTickets(@RequestParam(value = "rotating", defaultValue = "false") boolean rotating) {
		User u = current();
		var list = commerce.myTicketViews(commerce.tickets().findByUserIdOrderByCreatedAtDesc(u.getId()), rotating);
		return Map.of("tickets", list);
	}

	@GetMapping("/tickets/{id}/qr")
	public Map<String, Object> qr(@PathVariable UUID id,
			@RequestParam(value = "rotating", defaultValue = "false") boolean rotating) {
		return commerce.qrFor(current(), id, rotating);
	}

	@PostMapping("/waitlist/{ticketTypeId}/join")
	public Map<String, Object> waitlist(@PathVariable UUID ticketTypeId) {
		return commerce.joinWaitlist(current(), ticketTypeId);
	}

	@GetMapping("/waitlist/my")
	public Map<String, Object> myWait() {
		return Map.of("entries", commerce.waitlist().findByUserIdOrderByCreatedAtDesc(current().getId()));
	}

	@PostMapping("/group-bookings")
	@SuppressWarnings("unchecked")
	public Map<String, Object> group(@RequestBody Map<String, Object> body) {
		List<String> phones = body.get("phones") instanceof List<?> l ? l.stream().map(Object::toString).toList() : List.of();
		int hours = body.get("paymentDeadlineHours") == null ? 24 : Integer.parseInt(body.get("paymentDeadlineHours").toString());
		return commerce.createGroup(current(), UUID.fromString(body.get("eventId").toString()),
				UUID.fromString(body.get("ticketTypeId").toString()),
				Integer.parseInt(body.get("totalTickets").toString()), phones, hours);
	}

	@GetMapping("/group-bookings/{id}")
	public Map<String, Object> getGroup(@PathVariable UUID id) {
		return commerce.groupView(commerce.groups().findById(id).orElseThrow(() -> ApiException.notFound("Group not found")), current());
	}

	@GetMapping("/split/{id}")
	public Map<String, Object> splitPublic(@PathVariable UUID id) {
		return getGroup(id);
	}

	@PostMapping("/group-bookings/{id}/members/{memberId}/pay")
	public Map<String, Object> payShare(@PathVariable UUID id, @PathVariable UUID memberId) {
		return commerce.payGroupShare(current(), id, memberId);
	}

	@PostMapping("/organizer/orders/{id}/refund")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> refund(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
		return commerce.refundOrder(current(), id, body == null ? "Requested" : str(body, "reason"));
	}

	@PostMapping("/orders/{id}/refund")
	public Map<String, Object> buyerRefund(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
		return commerce.refundOrder(current(), id, body == null ? "Buyer request" : str(body, "reason"));
	}

	@GetMapping("/organizer/dashboard")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> dash() {
		return scan.organizerDashboard(current());
	}

	@GetMapping("/organizer/events/{id}/live")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> live(@PathVariable UUID id) {
		catalog.owned(current(), id);
		return scan.live(id);
	}

	@GetMapping("/organizer/events")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> orgEvents() {
		var o = catalog.requireOrganizer(current());
		var list = catalog.eventViews(catalog.events().findByOrganizerIdOrderByStartDateTimeDesc(o.getId()), true);
		return Map.of("events", list);
	}

	@PostMapping("/organizer/events/{id}/staff")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Object addStaff(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return catalog.addStaff(current(), id, body);
	}

	@GetMapping("/organizer/events/{id}/staff")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> listStaff(@PathVariable UUID id) {
		catalog.owned(current(), id);
		return Map.of("staff", catalog.staff().findByEventId(id));
	}

	@GetMapping("/organizer/payouts")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> payouts() {
		var o = catalog.requireOrganizer(current());
		return Map.of("payouts", commerce.payouts().findByOrganizerIdOrderByCreatedAtDesc(o.getId()));
	}

	@PostMapping("/staff/login")
	public Map<String, Object> staffLogin(@RequestBody Map<String, Object> body) {
		return catalog.staffLogin(String.valueOf(body.get("phone")), String.valueOf(body.get("pin")),
				UUID.fromString(body.get("eventId").toString()));
	}

	@PostMapping("/scan/validate")
	@PreAuthorize("hasAnyRole('STAFF','SCANNER','SUPERVISOR','BOX_OFFICE')")
	public Map<String, Object> validate(@RequestBody Map<String, Object> body) {
		String qr = String.valueOf(body.get("qrData"));
		if (za.vula.api.phoneless.PhonelessRules.isPrintToken(qr)) {
			return phoneless.validatePrint(AuthUser.current(), qr, str(body, "gate"));
		}
		return scan.validate(AuthUser.current(), String.valueOf(body.get("qrData")), str(body, "gate"),
				body.getOrDefault("scanMethod", "qr").toString());
	}

	@PostMapping("/scan/manual-lookup")
	@PreAuthorize("hasAnyRole('STAFF','SCANNER','SUPERVISOR','BOX_OFFICE')")
	public Map<String, Object> lookup(@RequestBody Map<String, Object> body) {
		String q = body.get("query") != null ? body.get("query").toString()
				: body.getOrDefault("phone", body.getOrDefault("bookingReference", "")).toString();
		return scan.lookup(AuthUser.current(), q);
	}

	@GetMapping("/scan/cache/{eventId}")
	@PreAuthorize("hasAnyRole('STAFF','SCANNER','SUPERVISOR','BOX_OFFICE')")
	public Map<String, Object> cache(@PathVariable UUID eventId) {
		return scan.cache(AuthUser.current(), eventId);
	}

	@PostMapping("/scan/sync")
	@PreAuthorize("hasAnyRole('STAFF','SCANNER','SUPERVISOR','BOX_OFFICE')")
	@SuppressWarnings("unchecked")
	public Map<String, Object> sync(@RequestBody Map<String, Object> body) {
		return scan.sync(AuthUser.current(), (List<Map<String, Object>>) body.get("scans"));
	}

	@GetMapping("/admin/organizers/pending")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> pending() {
		admin();
		return Map.of("organizers", catalog.organizers().findByStatus("pending_review"));
	}

	@PutMapping("/admin/organizers/{id}/approve")
	@PreAuthorize("hasRole('ADMIN')")
	public Organizer approve(@PathVariable UUID id) {
		admin();
		Organizer o = catalog.approve(id, true, null);
		adminConsole.audit(current(), "organiser.approve", "organizer", id, Map.of());
		return o;
	}

	@PutMapping("/admin/organizers/{id}/reject")
	@PreAuthorize("hasRole('ADMIN')")
	public Organizer reject(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		admin();
		String reason = za.vula.api.applications.ApplicationRules.declineReason(str(body, "reason"));
		Organizer o = catalog.approve(id, false, reason);
		adminConsole.audit(current(), "organiser.reject", "organizer", id, Map.of("reason", reason));
		return o;
	}

	@GetMapping("/support/lookup")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> support(@RequestParam(required = false) String q) {
		admin();
		if (q == null || q.isBlank()) {
			throw ApiException.bad("Enter a booking reference or phone number");
		}
		var byRef = commerce.tickets().findByBookingReference(q.toUpperCase());
		if (byRef.isPresent()) {
			Ticket t = byRef.get();
			Event e = catalog.events().findById(t.getEventId()).orElseThrow();
			return Map.of("ticket", commerce.ticketView(t, e, false), "user", auth.userView(auth.require(t.getUserId())));
		}
		var user = users.findByPhone(q.replaceAll("\\s", ""));
		if (user.isPresent()) {
			return Map.of("user", auth.userView(user.get()),
					"tickets", commerce.tickets().findByUserIdOrderByCreatedAtDesc(user.get().getId()).size());
		}
		throw ApiException.notFound("No match");
	}

	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.service.EngagementNotificationService engagementNotifications;

	@GetMapping("/notifications/my")
	public Map<String, Object> notes() {
		UUID me = current().getId();
		Map<String, Object> out = new java.util.LinkedHashMap<>();
		out.put("notifications", notifications.findByUserIdOrderBySentAtDesc(me));
		out.put("unreadCount", engagementNotifications.unreadCount(me));
		return out;
	}

	/** Marks the caller's unread in-app notifications as read (clears the unread badge). */
	@PostMapping("/notifications/read")
	public Map<String, Object> markNotesRead() {
		UUID me = current().getId();
		int marked = engagementNotifications.markAllRead(me);
		return Map.of("marked", marked, "unreadCount", engagementNotifications.unreadCount(me));
	}

	/** Unread in-app notification count for the bell badge. */
	@GetMapping("/notifications/unread-count")
	public Map<String, Object> unreadNotes() {
		return Map.of("unreadCount", engagementNotifications.unreadCount(current().getId()));
	}

	@GetMapping("/promos/validate")
	public Map<String, Object> validatePromo(@RequestParam String code, @RequestParam UUID eventId,
			@RequestParam(defaultValue = "0") String subtotal) {
		return growth.previewPromo(code, eventId, new java.math.BigDecimal(subtotal));
	}

	@PostMapping("/organizer/promos")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Object createPromo(@RequestBody Map<String, Object> body) {
		return growth.createPromo(current(), body);
	}

	@GetMapping("/organizer/promos")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> listPromos() {
		return Map.of("promos", growth.organizerPromos(current()));
	}

	@PutMapping("/organizer/promos/{id}/active")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> promoActive(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return growth.setPromoActive(current(), id, Boolean.parseBoolean(String.valueOf(body == null ? null : body.get("active"))));
	}

	@PostMapping("/orders/{id}/promo")
	public Map<String, Object> applyPromo(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return growth.applyPromo(current(), id, str(body, "code"));
	}

	@PostMapping("/orders/{id}/credit")
	public Map<String, Object> applyCredit(@PathVariable UUID id) {
		return growth.applyCredit(current(), id);
	}

	@PostMapping("/orders/{id}/referral")
	public Map<String, Object> orderReferral(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return growth.attachReferral(current(), id, str(body, "code"));
	}

	@GetMapping("/invite")
	public Map<String, Object> invite() {
		return growth.myInvite(current());
	}

	@GetMapping("/resale")
	public Map<String, Object> resale(@RequestParam(required = false) String city) {
		return Map.of("listings", growth.marketplace(city));
	}

	@GetMapping("/events/{id}/resale")
	public Map<String, Object> eventResale(@PathVariable UUID id) {
		return Map.of("listings", growth.eventResale(id));
	}

	@PutMapping("/organizer/events/{id}/resale-policy")
	public Map<String, Object> resalePolicy(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		Object pct = body.get("maxMarkupPct");
		return growth.setResalePolicy(current(), id, pct == null ? null : new java.math.BigDecimal(pct.toString()));
	}

	@GetMapping("/resale/{id}")
	public Map<String, Object> getResale(@PathVariable UUID id) {
		return growth.getListing(id);
	}

	@PostMapping("/tickets/{id}/resale")
	public Map<String, Object> listResale(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return growth.listTicket(current(), id, new java.math.BigDecimal(body.get("askingPrice").toString()));
	}

	@PostMapping("/resale/{id}/buy")
	public Map<String, Object> buyResale(@PathVariable UUID id) {
		return payments.startResale(current(), id);
	}

	@PostMapping("/resale/{id}/cancel")
	public Map<String, Object> cancelResale(@PathVariable UUID id) {
		return growth.cancelListing(current(), id);
	}

	@GetMapping("/tickets/{id}/wallet")
	public Map<String, Object> wallet(@PathVariable UUID id) {
		return growth.walletPass(current(), id);
	}

	@PostMapping("/tickets/{id}/transfer")
	public Map<String, Object> transfer(@PathVariable UUID id) {
		return growth.openTransfer(current(), id);
	}

	/** Named transfer: send the ticket straight to another Azantix account by phone number. The old QR dies at once. */
	@PostMapping("/tickets/{id}/send")
	public Map<String, Object> sendTicket(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return growth.sendToPhone(current(), id, String.valueOf(body.getOrDefault("phone", "")),
				body.get("holderName") == null ? null : String.valueOf(body.get("holderName")));
	}

	@GetMapping("/transfers/{token}")
	public Map<String, Object> transferPreview(@PathVariable String token) {
		return growth.previewTransfer(token);
	}

	@PostMapping("/transfers/{token}/claim")
	public Map<String, Object> claimTransfer(@PathVariable String token) {
		return growth.claimTransfer(current(), token);
	}

	@PostMapping("/organizer/events/{id}/links")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> createLink(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return growth.createTrackingLink(current(), id, str(body, "label"));
	}

	@GetMapping("/organizer/events/{id}/links")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> links(@PathVariable UUID id) {
		return Map.of("links", growth.listTrackingLinks(current(), id));
	}

	@PostMapping("/organizers/{id}/follow")
	public Map<String, Object> follow(@PathVariable UUID id) {
		return growth.follow(current(), id, true);
	}

	@DeleteMapping("/organizers/{id}/follow")
	public Map<String, Object> unfollow(@PathVariable UUID id) {
		return growth.follow(current(), id, false);
	}

	@GetMapping("/o/{slug}")
	public Map<String, Object> organiser(@PathVariable String slug) {
		User viewer = viewer();
		return growth.organiserProfile(slug, viewer == null ? null : viewer.getId());
	}

	private User current() {
		return auth.require(AuthUser.current().id());
	}

	private User viewer() {
		return AuthUser.optional().map(a -> auth.require(a.id())).orElse(null);
	}

	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.admin.AdminService adminConsole;

	private void admin() {
		AccessPolicy.requireAdmin(AuthUser.current());
		if (!AccessPolicy.isAdmin(current().getRole())) {
			throw ApiException.forbidden("Admin only");
		}
	}

	private String str(Map<String, Object> body, String key) {
		if (body == null || body.get(key) == null) return null;
		return body.get(key).toString();
	}
}

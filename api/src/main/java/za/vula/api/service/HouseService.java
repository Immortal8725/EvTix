package za.vula.api.service;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.campus.OrderTotals;
import za.vula.api.common.ApiException;
import za.vula.api.common.PhaseMath;
import za.vula.api.common.Util;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.DoorAudit;
import za.vula.api.domain.DoorBadge;
import za.vula.api.domain.EmbedOrigin;
import za.vula.api.domain.Event;
import za.vula.api.domain.Order;
import za.vula.api.domain.OrderItem;
import za.vula.api.domain.Seat;
import za.vula.api.domain.SeatSection;
import za.vula.api.domain.Ticket;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.User;
import za.vula.api.organiser.DoorTill;
import za.vula.api.organiser.EmbedPolicy;
import za.vula.api.organiser.SealRules;
import za.vula.api.organiser.SeatHold;
import za.vula.api.payments.PaymentCheckout;
import za.vula.api.payments.PaymentGateway;
import za.vula.api.payments.PaymentRail;
import za.vula.api.payments.PaymentRails;
import za.vula.api.repo.DoorAuditRepo;
import za.vula.api.repo.DoorBadgeRepo;
import za.vula.api.repo.EmbedOriginRepo;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrderItemRepo;
import za.vula.api.repo.OrderRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.SeatRepo;
import za.vula.api.repo.SeatSectionRepo;
import za.vula.api.repo.TicketRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.security.AuthUser;

@Service
public class HouseService {
	@org.springframework.beans.factory.annotation.Autowired
	@org.springframework.context.annotation.Lazy
	private za.vula.api.phoneless.PhonelessService phoneless;

	@org.springframework.beans.factory.annotation.Autowired
	@org.springframework.context.annotation.Lazy
	private CommerceService commerce;

	static final String SEATED = "seated-section";

	private final CatalogService catalog;
	private final QueueService queue;
	private final AuthService auth;
	private final PaymentGateway payments;
	private final EventRepo events;
	private final EmbedOriginRepo origins;
	private final SeatSectionRepo sections;
	private final SeatRepo seats;
	private final TicketTypeRepo types;
	private final TicketRepo tickets;
	private final OrderRepo orders;
	private final OrderItemRepo items;
	private final DoorAuditRepo audits;
	private final DoorBadgeRepo badges;
	private final VulaProperties props;
	private final StringRedisTemplate redis;
	private final OrganizerRepo organizers;

	public HouseService(CatalogService catalog, QueueService queue, AuthService auth, PaymentGateway payments,
			EventRepo events, EmbedOriginRepo origins, SeatSectionRepo sections, SeatRepo seats, TicketTypeRepo types,
			TicketRepo tickets, OrderRepo orders, OrderItemRepo items, DoorAuditRepo audits, DoorBadgeRepo badges,
			VulaProperties props, StringRedisTemplate redis, OrganizerRepo organizers) {
		this.catalog = catalog;
		this.queue = queue;
		this.auth = auth;
		this.payments = payments;
		this.events = events;
		this.origins = origins;
		this.sections = sections;
		this.seats = seats;
		this.types = types;
		this.tickets = tickets;
		this.orders = orders;
		this.items = items;
		this.audits = audits;
		this.badges = badges;
		this.props = props;
		this.redis = redis;
		this.organizers = organizers;
	}

	@Transactional
	public Map<String, Object> saveEmbed(User user, UUID eventId, Map<String, Object> body, String webOrigin) {
		Event event = catalog.owned(user, eventId);
		List<String> clean = EmbedPolicy.normalizeAll(stringList(body.get("origins")));
		if (body.get("origins") != null && clean.isEmpty() && !stringList(body.get("origins")).isEmpty()) {
			throw ApiException.bad("Enter a full site origin like https://theatre.example");
		}
		origins.deleteByEventId(event.getId());
		for (String origin : clean) {
			EmbedOrigin row = new EmbedOrigin();
			row.setEventId(event.getId());
			row.setOrigin(origin);
			origins.save(row);
		}
		return embedView(event, webOrigin);
	}

	public Map<String, Object> embedSettings(User user, UUID eventId, String webOrigin) {
		return embedView(catalog.owned(user, eventId), webOrigin);
	}

	public Map<String, Object> embedPolicy(String slug) {
		Event event = published(slug);
		List<String> listed = listed(event.getId());
		return Map.of("frameAncestors", EmbedPolicy.frameAncestors(listed), "origins", listed, "slug", event.getSlug());
	}

	public Map<String, Object> embedShop(String slug, String originHeader, String referer, String parent) {
		Event event = published(slug);
		List<String> listed = listed(event.getId());
		String origin = EmbedPolicy.requestOrigin(originHeader, referer, parent);
		if (!EmbedPolicy.allowed(origin, listed)) {
			throw ApiException.forbidden("This site is not allowed to embed this shop");
		}
		Map<String, Object> view = catalog.eventView(event, false);
		view.put("rails", PaymentRails.forCountry(event.getCountry()));
		view.put("embed", true);
		view.put("seated", !sections.findByEventIdOrderBySortOrderAsc(event.getId()).isEmpty());
		return view;
	}

	@Transactional
	public Map<String, Object> saveQueue(User user, UUID eventId, Map<String, Object> body) {
		Event event = catalog.owned(user, eventId);
		boolean enabled = bool(body.get("enabled"));
		OffsetDateTime starts = body.get("startsAt") == null || body.get("startsAt").toString().isBlank()
				? null
				: OffsetDateTime.parse(body.get("startsAt").toString());
		int batchSize = body.get("batchSize") == null ? 25 : Integer.parseInt(body.get("batchSize").toString());
		int batchSeconds = body.get("batchSeconds") == null ? 60 : Integer.parseInt(body.get("batchSeconds").toString());
		return queue.save(event, enabled, starts, batchSize, batchSeconds);
	}

	@Transactional
	public Map<String, Object> joinQueue(User user, UUID eventId) {
		Event event = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		CommerceService.requireCampusAudience(user, event);
		return queue.join(user, event);
	}

	@Transactional
	public Map<String, Object> queueStatus(UUID eventId, UUID userId) {
		Event event = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		return queue.status(event, userId);
	}

	@Transactional
	public Map<String, Object> saveSeal(User user, UUID eventId, Map<String, Object> body) {
		Event event = catalog.owned(user, eventId);
		Integer hours = null;
		if (body.get("hoursBefore") != null && !body.get("hoursBefore").toString().isBlank()) {
			hours = Integer.parseInt(body.get("hoursBefore").toString());
		}
		if (hours != null && (hours < 0 || hours > 168)) {
			throw ApiException.bad("Seal window must be between 0 and 168 hours");
		}
		event.setSealHoursBefore(hours);
		events.save(event);
		Map<String, Object> out = new HashMap<>();
		out.put("sealHoursBefore", hours);
		out.put("unsealsAt", SealRules.unsealsAt(event.getStartDateTime(), hours));
		return out;
	}

	@Transactional
	@SuppressWarnings("unchecked")
	public Map<String, Object> saveSeatMap(User user, UUID eventId, Map<String, Object> body) {
		Event event = catalog.owned(user, eventId);
		requireNonDropIn(event);
		if (seats.existsByEventIdAndStatus(event.getId(), "sold") || seats.existsByEventIdAndStatus(event.getId(), "held")) {
			throw ApiException.bad("Seats are already held or sold");
		}
		for (TicketType tt : types.findByEventIdOrderBySortOrderAsc(event.getId())) {
			if (SEATED.equals(tt.getDescription()) && tt.getQuantitySold() == 0 && tt.getQuantityHeld() == 0) {
				tt.setActive(false);
				types.save(tt);
			}
		}
		seats.deleteByEventId(event.getId());
		sections.deleteByEventId(event.getId());
		Object raw = body.get("sections");
		if (!(raw instanceof List<?> list) || list.isEmpty()) {
			refreshCapacity(event);
			return seatMap(event.getId());
		}
		event.setSeatStage(za.vula.api.organiser.SeatPlan.stage(body.get("stage")));
		events.save(event);
		int sort = 0;
		int total = 0;
		for (Object item : list) {
			Map<String, Object> spec = (Map<String, Object>) item;
			String name = spec.get("name") == null ? "" : spec.get("name").toString().trim();
			if (name.isBlank()) {
				throw ApiException.bad("Each section needs a name");
			}
			BigDecimal price = Util.money(new BigDecimal(spec.get("price").toString()));
			if (price.signum() < 0) {
				throw ApiException.bad("Section price cannot be negative");
			}
			List<Map<String, Object>> rows = (List<Map<String, Object>>) spec.get("rows");
			if (rows == null || rows.isEmpty()) {
				throw ApiException.bad(name + " needs at least one row");
			}
			Object layoutSpec = spec.get("layout");
			boolean tables = layoutSpec instanceof Map<?, ?> lm
					&& za.vula.api.organiser.SeatPlan.TABLES.equals(za.vula.api.organiser.SeatPlan.kind(lm.get("kind")));
			int count = 0;
			for (Map<String, Object> row : rows) {
				String label = row.get("label") == null ? "" : row.get("label").toString().trim().toUpperCase(Locale.ROOT);
				int seatsInRow = Integer.parseInt(row.get("seats").toString());
				if (label.isBlank() || seatsInRow < 1 || seatsInRow > 80) {
					throw ApiException.bad("Rows need a label and 1–80 seats");
				}
				if (tables && seatsInRow > 16) {
					throw ApiException.bad("A round table seats up to 16");
				}
				count += seatsInRow;
			}
			if (count < 1) {
				throw ApiException.bad(name + " needs seats");
			}
			total += count;
			if (total > 2000) {
				throw ApiException.bad("A map can hold up to 2000 seats");
			}
			TicketType tt = new TicketType();
			tt.setEventId(event.getId());
			tt.setName(name);
			tt.setPrice(price);
			tt.setQuantityTotal(count);
			tt.setQuantityAvailable(count);
			tt.setQuantityHeld(0);
			tt.setQuantitySold(0);
			tt.setDescription(SEATED);
			tt.setMaxPerOrder(Math.min(10, count));
			tt.setSortOrder(sort);
			tt.setActive(true);
			tt = types.save(tt);
			SeatSection section = new SeatSection();
			section.setEventId(event.getId());
			section.setName(name);
			section.setPrice(price);
			section.setColour(colour(spec.get("colour")));
			section.setSortOrder(sort);
			section.setTicketTypeId(tt.getId());
			section.setLayout(za.vula.api.organiser.SeatPlan.layout(spec.get("layout")));
			section = sections.save(section);
			for (Map<String, Object> row : rows) {
				String label = row.get("label").toString().trim().toUpperCase(Locale.ROOT);
				int seatsInRow = Integer.parseInt(row.get("seats").toString());
				for (int n = 1; n <= seatsInRow; n++) {
					Seat seat = new Seat();
					seat.setSectionId(section.getId());
					seat.setEventId(event.getId());
					seat.setRowLabel(label);
					seat.setSeatNumber(n);
					seat.setStatus("available");
					seats.save(seat);
				}
			}
			sort++;
		}
		refreshCapacity(event);
		return seatMap(event.getId());
	}

	/** Best seats together for a buyer: GET /events/{id}/seats/best. Returns seat ids and labels, nothing is held yet. */
	public Map<String, Object> bestSeats(UUID eventId, int count, String sectionId, boolean wheelchair) {
		if (count < 1 || count > props.platform().maxTicketsPerOrder()) {
			throw ApiException.bad("Choose 1 to " + props.platform().maxTicketsPerOrder() + " seats");
		}
		OffsetDateTime now = OffsetDateTime.now();
		List<za.vula.api.organiser.SeatExtras.Row> rows = new ArrayList<>();
		Map<String, String> labels = new HashMap<>();
		int order = 0;
		for (SeatSection section : sections.findByEventIdOrderBySortOrderAsc(eventId)) {
			String kind = za.vula.api.organiser.SeatPlan.kindOf(section.getLayout());
			Map<String, List<za.vula.api.organiser.SeatExtras.Spot>> byRow = new LinkedHashMap<>();
			for (Seat seat : seats.findBySectionIdOrderByRowLabelAscSeatNumberAsc(section.getId())) {
				boolean free = SeatHold.free(seat.getStatus(), seat.getHoldExpiresAt(), now);
				byRow.computeIfAbsent(seat.getRowLabel(), k -> new ArrayList<>()).add(new za.vula.api.organiser.SeatExtras.Spot(
						seat.getId().toString(), seat.getSeatNumber(), free, "wheelchair".equals(seat.getTag())));
				labels.put(seat.getId().toString(), za.vula.api.organiser.SeatPlan.seatLabel(kind, seat.getRowLabel(), seat.getSeatNumber()));
			}
			List<String> sorted = new ArrayList<>(byRow.keySet());
			sorted.sort((a, b) -> za.vula.api.organiser.SeatPlan.compareRows(kind, a, b));
			for (int i = 0; i < sorted.size(); i++) {
				rows.add(new za.vula.api.organiser.SeatExtras.Row(section.getId().toString(), order, i, byRow.get(sorted.get(i))));
			}
			order++;
		}
		List<String> ids = za.vula.api.organiser.SeatExtras.best(rows, count, sectionId, wheelchair);
		Map<String, Object> out = new HashMap<>();
		out.put("seatIds", ids);
		out.put("labels", ids.stream().map(labels::get).toList());
		out.put("found", !ids.isEmpty());
		if (ids.isEmpty()) {
			out.put("message", "No " + count + " seats together right now. Try fewer seats or pick them on the map.");
		}
		return out;
	}

	/** Organiser seat tools: hold, block, release, tag wheelchair seats or paint a price. Owner-only. */
	@Transactional
	public Map<String, Object> seatAttributes(User user, UUID eventId, Map<String, Object> body) {
		Event event = catalog.owned(user, eventId);
		String action = String.valueOf(body.getOrDefault("action", "")).trim().toLowerCase(Locale.ROOT);
		Object rawIds = body.get("seatIds");
		if (!(rawIds instanceof List<?> list) || list.isEmpty()) {
			throw ApiException.bad("Choose at least one seat");
		}
		if (list.size() > za.vula.api.organiser.SeatExtras.MAX_BATCH) {
			throw ApiException.bad("Too many seats at once");
		}
		BigDecimal price = null;
		if (body.get("price") != null && !String.valueOf(body.get("price")).isBlank()) {
			try {
				price = new BigDecimal(String.valueOf(body.get("price")));
			} catch (NumberFormatException e) {
				throw ApiException.bad("Give a price like 250 or 250.00");
			}
		}
		String note = body.get("note") == null ? null : String.valueOf(body.get("note"));
		int changed = 0;
		for (Object raw : list) {
			UUID id;
			try {
				id = UUID.fromString(String.valueOf(raw));
			} catch (IllegalArgumentException e) {
				throw ApiException.bad("Bad seat id");
			}
			Seat seat = seats.findById(id).orElseThrow(() -> ApiException.notFound("Seat not found"));
			if (!seat.getEventId().equals(event.getId())) {
				throw ApiException.bad("Seat is for a different event");
			}
			String status = seat.getStatus();
			if ("held".equals(status) && SeatHold.free(status, seat.getHoldExpiresAt(), OffsetDateTime.now())) {
				status = "available";
			}
			za.vula.api.organiser.SeatExtras.Change c;
			try {
				c = za.vula.api.organiser.SeatExtras.apply(action, status, seat.getTag(), seat.getPriceOverride(), price, note);
			} catch (IllegalArgumentException e) {
				throw ApiException.bad(e.getMessage());
			} catch (IllegalStateException e) {
				throw ApiException.conflict(e.getMessage());
			}
			if ("unprice".equals(action)) {
				c = new za.vula.api.organiser.SeatExtras.Change(c.status(), c.tag(), null, c.note());
			}
			if (!c.status().equals(seat.getStatus())) {
				seat.setHoldOrderId(null);
				seat.setHoldExpiresAt(null);
			}
			seat.setStatus(c.status());
			seat.setTag(c.tag());
			seat.setPriceOverride(c.price());
			seat.setHoldNote(c.note());
			seats.save(seat);
			changed++;
		}
		Map<String, Object> out = new HashMap<>(seatMap(event.getId()));
		out.put("changed", changed);
		return out;
	}

	public Map<String, Object> seatMap(UUID eventId) {
		List<SeatSection> secs = sections.findByEventIdOrderBySortOrderAsc(eventId);
		List<Map<String, Object>> out = new ArrayList<>();
		OffsetDateTime now = OffsetDateTime.now();
		for (SeatSection section : secs) {
			Map<String, List<Map<String, Object>>> rows = new LinkedHashMap<>();
			for (Seat seat : seats.findBySectionIdOrderByRowLabelAscSeatNumberAsc(section.getId())) {
				String status = seat.getStatus();
				if (SeatHold.free(status, seat.getHoldExpiresAt(), now) && !"available".equals(status) && !"sold".equals(status)) {
					status = "available";
				}
				if ("sold".equals(seat.getStatus())) {
					status = "sold";
				} else if ("reserved".equals(seat.getStatus()) || "blocked".equals(seat.getStatus())) {
					status = za.vula.api.organiser.SeatExtras.publicStatus(seat.getStatus());
				} else if ("held".equals(seat.getStatus()) && !SeatHold.free(seat.getStatus(), seat.getHoldExpiresAt(), now)) {
					status = "held";
				} else {
					status = "available";
				}
				Map<String, Object> sv = new HashMap<>();
				sv.put("id", seat.getId());
				sv.put("number", seat.getSeatNumber());
				sv.put("status", status);
				sv.put("price", za.vula.api.organiser.SeatExtras.priceOf(seat.getPriceOverride(), section.getPrice()));
				if (seat.getTag() != null) {
					sv.put("tag", seat.getTag());
				}
				rows.computeIfAbsent(seat.getRowLabel(), k -> new ArrayList<>()).add(sv);
			}
			List<Map<String, Object>> rowViews = new ArrayList<>();
			String kind = za.vula.api.organiser.SeatPlan.kindOf(section.getLayout());
			rows.keySet().stream().sorted((a, b) -> za.vula.api.organiser.SeatPlan.compareRows(kind, a, b))
					.forEach(label -> rowViews.add(Map.of("label", label, "seats", rows.get(label))));
			Map<String, Object> view = new HashMap<>();
			view.put("id", section.getId());
			view.put("name", section.getName());
			view.put("price", section.getPrice());
			view.put("colour", section.getColour() == null ? "#e4b93b" : section.getColour());
			view.put("ticketTypeId", section.getTicketTypeId());
			view.put("rows", rowViews);
			view.put("layout", za.vula.api.organiser.SeatPlan.read(section.getLayout()));
			out.add(view);
		}
		Map<String, Object> res = new HashMap<>();
		res.put("seated", !out.isEmpty());
		res.put("sections", out);
		res.put("stage", events.findById(eventId).map(e -> za.vula.api.organiser.SeatPlan.read(e.getSeatStage())).orElse(Map.of()));
		return res;
	}

	@Transactional
	public Map<String, Object> holdSeats(User user, UUID eventId, List<UUID> seatIds) {
		Event event = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		CommerceService.requireCampusAudience(user, event);
		if (event.isStudentGated()) commerce.requireStudentProfile(user, event);
		if (!"published".equals(event.getStatus())) {
			throw ApiException.bad("This event is not on sale");
		}
		queue.requireAdmitted(user, event);
		if (seatIds == null || seatIds.isEmpty()) {
			throw ApiException.bad("Choose at least one seat");
		}
		if (seatIds.size() > props.platform().maxTicketsPerOrder()) {
			throw ApiException.bad("Max " + props.platform().maxTicketsPerOrder() + " tickets per order");
		}
		List<Seat> chosen = new ArrayList<>();
		List<SeatHold.Seat> snapshot = new ArrayList<>();
		List<String> wanted = new ArrayList<>();
		for (UUID id : seatIds) {
			Seat seat = seats.findById(id).orElseThrow(() -> ApiException.notFound("Seat not found"));
			if (!seat.getEventId().equals(eventId)) {
				throw ApiException.bad("Seat is for a different event");
			}
			chosen.add(seat);
			snapshot.add(new SeatHold.Seat(seat.getId().toString(), seat.getStatus(), seat.getHoldExpiresAt()));
			wanted.add(seat.getId().toString());
		}
		try {
			SeatHold.hold(snapshot, wanted, OffsetDateTime.now(), props.platform().holdSeconds());
		} catch (IllegalStateException ex) {
			throw ApiException.conflict(SeatHold.DOUBLE_SOLD);
		}
		// One order line per (ticket type, price), so painted seat prices are charged exactly.
		Map<String, Integer> qtyByLine = new LinkedHashMap<>();
		Map<String, UUID> typeByLine = new HashMap<>();
		Map<String, BigDecimal> priceByLine = new HashMap<>();
		Map<UUID, Integer> qtyByType = new LinkedHashMap<>();
		BigDecimal subtotal = BigDecimal.ZERO;
		for (Seat seat : chosen) {
			SeatSection section = sections.findById(seat.getSectionId()).orElseThrow();
			BigDecimal price = za.vula.api.organiser.SeatExtras.priceOf(seat.getPriceOverride(), section.getPrice());
			String key = section.getTicketTypeId() + "|" + price.toPlainString();
			qtyByLine.merge(key, 1, Integer::sum);
			typeByLine.put(key, section.getTicketTypeId());
			priceByLine.put(key, price);
			qtyByType.merge(section.getTicketTypeId(), 1, Integer::sum);
			subtotal = subtotal.add(price);
		}
		Order order = newHeldOrder(user, event, subtotal, chosen.size());
		for (Map.Entry<UUID, Integer> line : qtyByType.entrySet()) {
			TicketType tt = types.lockById(line.getKey()).orElseThrow();
			int qty = line.getValue();
			if (tt.getQuantityAvailable() < qty) {
				throw ApiException.conflict("Those seats are no longer free");
			}
			tt.setQuantityAvailable(tt.getQuantityAvailable() - qty);
			tt.setQuantityHeld(tt.getQuantityHeld() + qty);
			types.save(tt);
		}
		for (Map.Entry<String, Integer> line : qtyByLine.entrySet()) {
			int qty = line.getValue();
			BigDecimal price = priceByLine.get(line.getKey());
			OrderItem item = new OrderItem();
			item.setOrderId(order.getId());
			item.setTicketTypeId(typeByLine.get(line.getKey()));
			item.setQuantity(qty);
			item.setUnitPrice(price);
			item.setTotalPrice(Util.money(price.multiply(BigDecimal.valueOf(qty))));
			items.save(item);
		}
		for (Seat seat : chosen) {
			int updated = seats.holdIfFree(seat.getId(), eventId, order.getId(), order.getHoldExpiresAt(), OffsetDateTime.now());
			if (updated != 1) {
				throw ApiException.conflict(SeatHold.DOUBLE_SOLD);
			}
		}
		rememberHold(order.getId(), eventId, chosen.size());
		Map<String, Object> out = new HashMap<>();
		out.put("id", order.getId());
		out.put("status", "held");
		out.put("paid", false);
		out.put("channel", "online");
		out.put("holdExpiresAt", order.getHoldExpiresAt());
		out.put("checkoutPath", "/checkout/" + order.getId());
		return out;
	}

	@Transactional
	public Map<String, Object> doorSale(AuthUser staff, Map<String, Object> body) {
		DoorTill.require(staff.role());
		Object existing = body.get("orderId");
		DoorTill.refuseExistingOrder(existing != null && !existing.toString().isBlank());
		if (DoorTill.marksOnlineOrderPaid(str(body, "tender"))) {
			throw ApiException.forbidden("Door till cannot mark an online order paid");
		}
		UUID eventId = UUID.fromString(body.get("eventId").toString());
		if (staff.eventId() == null || !staff.eventId().equals(eventId)) {
			throw ApiException.forbidden("Door till is only for your gate");
		}
		String tender = str(body, "tender");
		if (!"cash".equals(tender) && !"card".equals(tender)) {
			throw ApiException.bad("Choose cash or card");
		}
		String buyerName = str(body, "buyerName");
		if (buyerName == null || buyerName.isBlank()) {
			throw ApiException.bad("Add the guest name for the slip");
		}
		int qty = Integer.parseInt(body.get("quantity").toString());
		if (qty < 1 || qty > props.platform().maxTicketsPerOrder()) {
			throw ApiException.bad("Quantity is out of range");
		}
		Event event = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		User user = tillAccount(staff, event);
		if (!"published".equals(event.getStatus())) {
			throw ApiException.bad("This event is not on sale");
		}
		TicketType tt = types.lockById(UUID.fromString(body.get("ticketTypeId").toString()))
				.orElseThrow(() -> ApiException.notFound("Ticket type not found"));
		if (!tt.getEventId().equals(eventId)) {
			throw ApiException.bad("Ticket does not belong to this event");
		}
		if (tt.getQuantityAvailable() < qty) {
			throw ApiException.conflict("Not enough tickets left");
		}
		SeatSection section = sections.findByTicketTypeId(tt.getId()).orElse(null);
		List<Seat> picked = pickSeats(section, qty);
		BigDecimal subtotal = Util.money(tt.getPrice().multiply(BigDecimal.valueOf(qty)));
		Order order = newHeldOrder(user, event, subtotal, qty);
		order.setChannel("door");
		order.setDoorTender(tender);
		order.setDoorStaffId(staff.staffId() != null ? staff.staffId() : staff.id());
		order.setBuyerName(buyerName.trim());
		orders.save(order);
		tt.setQuantityAvailable(tt.getQuantityAvailable() - qty);
		if ("cash".equals(tender)) {
			tt.setQuantitySold(tt.getQuantitySold() + qty);
		} else {
			tt.setQuantityHeld(tt.getQuantityHeld() + qty);
		}
		types.save(tt);
		OrderItem item = new OrderItem();
		item.setOrderId(order.getId());
		item.setTicketTypeId(tt.getId());
		item.setQuantity(qty);
		item.setUnitPrice(tt.getPrice());
		item.setTotalPrice(subtotal);
		item = items.save(item);
		if ("cash".equals(tender)) {
			for (Seat seat : picked) {
				if (seats.sellIfFree(seat.getId(), eventId, order.getId(), OffsetDateTime.now()) != 1) {
					throw ApiException.conflict(SeatHold.DOUBLE_SOLD);
				}
			}
			order.setStatus(DoorTill.cashStatus());
			order.setPaymentMethod("door_cash");
			order.setPaymentCompletedAt(null);
			orders.save(order);
			List<Map<String, Object>> slips = issueDoorTickets(order, item, event, user, buyerName.trim(), picked, section);
			refreshSoldOut(event);
			audit(eventId, staff.id(), "cash_recorded", "cash", order.getTotal(), order.getId(), null,
					"Cash taken at the door by gate staff. Not an online payment.");
			Map<String, Object> out = new HashMap<>();
			out.put("orderId", order.getId());
			out.put("channel", "door");
			out.put("tender", "cash");
			out.put("status", DoorTill.cashStatus());
			out.put("paid", false);
			out.put("paidOnline", false);
			out.put("cashRecorded", true);
			out.put("amount", order.getTotal());
			out.put("currency", order.getCurrency());
			out.put("buyerName", buyerName.trim());
			out.put("message", "Cash recorded by gate staff. This is not an online payment.");
			out.put("tickets", slips);
			return out;
		}
		for (Seat seat : picked) {
			if (seats.holdIfFree(seat.getId(), eventId, order.getId(), order.getHoldExpiresAt(), OffsetDateTime.now()) != 1) {
				throw ApiException.conflict(SeatHold.DOUBLE_SOLD);
			}
		}
		rememberHold(order.getId(), eventId, qty);
		// Door card sale: card where the country has it, otherwise that country's main rail.
		java.util.List<String> rails = PaymentRails.forCountry(event.getCountry());
		String method = rails.contains("card") ? "card" : rails.get(0);
		PaymentRail rail = PaymentRail.of(method, order.getCurrency());
		audit(eventId, staff.id(), "card_checkout", "card", order.getTotal(), order.getId(), null,
				"Card checkout started on the event rails. Unpaid until the provider webhook.");
		if (!payments.isLive(rail)) {
			Map<String, Object> out = new HashMap<>(PaymentCheckout.unconfigured(order.getId(), rail));
			out.put("channel", "door");
			out.put("tender", "card");
			out.put("paid", false);
			out.put("paidOnline", false);
			out.put("cashRecorded", false);
			out.put("checkoutPath", "/checkout/" + order.getId());
			return out;
		}
		order.setStatus("payment_pending");
		order.setPaymentMethod(method);
		orders.save(order);
		Map<String, Object> started = new HashMap<>(payments.initiate(user, order, method));
		started.put("channel", "door");
		started.put("tender", "card");
		started.put("paid", false);
		started.put("paidOnline", false);
		started.put("cashRecorded", false);
		started.put("checkoutPath", "/checkout/" + order.getId());
		return started;
	}

	@Transactional
	public Map<String, Object> doorBadge(AuthUser staff, Map<String, Object> body) {
		DoorTill.require(staff.role());
		UUID eventId = UUID.fromString(body.get("eventId").toString());
		if (staff.eventId() == null || !staff.eventId().equals(eventId)) {
			throw ApiException.forbidden("Door till is only for your gate");
		}
		String kind = str(body, "kind");
		if (kind == null || !List.of("crew", "vendor", "guest").contains(kind.toLowerCase(Locale.ROOT))) {
			throw ApiException.bad("Badge kind must be crew, vendor, or guest");
		}
		String name = str(body, "name");
		if (name == null || name.isBlank()) {
			throw ApiException.bad("Add the name to print");
		}
		Event event = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		DoorBadge badge = new DoorBadge();
		badge.setEventId(eventId);
		badge.setStaffUserId(staff.id());
		badge.setKind(kind.toLowerCase(Locale.ROOT));
		badge.setHolderName(name.trim());
		badge.setDetail(str(body, "detail"));
		badge.setCode("BDG" + Util.randomHex(4).toUpperCase(Locale.ROOT));
		badge = badges.save(badge);
		audit(eventId, staff.id(), "badge_printed", null, null, null, badge.getId(),
				"Printed a " + badge.getKind() + " badge. Not a paid ticket.");
		Map<String, Object> out = new HashMap<>();
		out.put("id", badge.getId());
		out.put("kind", badge.getKind());
		out.put("name", badge.getHolderName());
		out.put("detail", badge.getDetail() == null ? "" : badge.getDetail());
		out.put("code", badge.getCode());
		out.put("event", event.getTitle());
		out.put("venue", event.getVenueName());
		out.put("when", event.getStartDateTime());
		out.put("ticket", false);
		return out;
	}

	public Map<String, Object> doorAudit(AuthUser staff, UUID eventId) {
		DoorTill.require(staff.role());
		if (staff.eventId() == null || !staff.eventId().equals(eventId)) {
			throw ApiException.forbidden("Door till is only for your gate");
		}
		List<Map<String, Object>> rows = new ArrayList<>();
		for (DoorAudit row : audits.findByEventIdOrderByCreatedAtDesc(eventId)) {
			Map<String, Object> view = new HashMap<>();
			view.put("id", row.getId());
			view.put("action", row.getAction());
			view.put("tender", row.getTender());
			view.put("amount", row.getAmount());
			view.put("orderId", row.getOrderId());
			view.put("note", row.getNote());
			view.put("at", row.getCreatedAt());
			view.put("onlinePayment", false);
			rows.add(view);
		}
		return Map.of("entries", rows);
	}

	private List<Seat> pickSeats(SeatSection section, int qty) {
		if (section == null) {
			return List.of();
		}
		List<Seat> picked = new ArrayList<>();
		OffsetDateTime now = OffsetDateTime.now();
		for (Seat seat : seats.findBySectionIdOrderByRowLabelAscSeatNumberAsc(section.getId())) {
			if (SeatHold.free(seat.getStatus(), seat.getHoldExpiresAt(), now)) {
				picked.add(seat);
				if (picked.size() == qty) {
					break;
				}
			}
		}
		if (picked.size() < qty) {
			throw ApiException.conflict("Not enough seats left in " + section.getName());
		}
		return picked;
	}

	/**
	 * Gate staff sign in with phone + PIN and need not have a buyer account. Door sales are
	 * booked to the staff member's own account when they have one, otherwise to the organiser's
	 * account for that event, so the order always has an owner on record.
	 */
	User tillAccount(AuthUser staff, Event event) {
		return auth.find(staff.id())
				.or(() -> organizers.findById(event.getOrganizerId()).flatMap(o -> auth.find(o.getUserId())))
				.orElseThrow(() -> ApiException.conflict("This event has no organiser account for door sales"));
	}

	private List<Map<String, Object>> issueDoorTickets(Order order, OrderItem item, Event event, User user, String buyerName,
			List<Seat> picked, SeatSection section) {
		List<Map<String, Object>> slips = new ArrayList<>();
		OffsetDateTime unseals = SealRules.unsealsAt(event.getStartDateTime(), event.getSealHoursBefore());
		boolean show = SealRules.showCode(unseals, OffsetDateTime.now());
		for (int i = 0; i < item.getQuantity(); i++) {
			Ticket t = new Ticket();
			t.setOrderId(order.getId());
			t.setOrderItemId(item.getId());
			t.setTicketTypeId(item.getTicketTypeId());
			t.setEventId(event.getId());
			t.setUserId(user.getId());
			t.setBookingReference(Util.bookingRef());
			t.setStatus("valid");
			t.setQrSeed(Util.randomHex(16));
			t.setNfcUid(PhaseMath.nfcUid(t.getBookingReference()));
			t.setHolderName(buyerName);
			t.setUnsealsAt(unseals);
			if (i < picked.size()) {
				Seat seat = picked.get(i);
				t.setSeatId(seat.getId());
				String label = (section == null ? "" : section.getName() + " ") + seat.getRowLabel() + seat.getSeatNumber();
				t.setSeatLabel(label.trim());
			}
			t = tickets.save(t);
			if (t.getSeatId() != null) {
				Seat seat = seats.findById(t.getSeatId()).orElseThrow();
				seat.setTicketId(t.getId());
				seat.setStatus("sold");
				seat.setHoldOrderId(order.getId());
				seats.save(seat);
			}
			Map<String, Object> slip = new HashMap<>();
			slip.put("id", t.getId());
			slip.put("bookingReference", t.getBookingReference());
			slip.put("holderName", buyerName);
			slip.put("seatLabel", t.getSeatLabel() == null ? "" : t.getSeatLabel());
			// Wristband or slip code for guests with no phone: single-use, typed at the gate.
			tickets.flush(); // the code is written with JDBC, so the new ticket row must exist first
			slip.put("doorCode", phoneless.slipCode(t.getId()));
			slip.put("sealed", !show);
			slip.put("unsealsAt", unseals);
			if (show) {
				int window = Util.qrWindow(OffsetDateTime.now(), props.qr().windowHours());
				slip.put("qrData", Util.qrPayload(t.getId().toString(), t.getEventId().toString(), t.getQrSeed(), window,
						props.qr().hmacSecret()));
			}
			slips.add(slip);
		}
		return slips;
	}

	private static void requireNonDropIn(Event event) {
		if (za.vula.api.listing.ExternalListing.isDropIn(event)) throw ApiException.bad("This is a drop-in activity. Tickets are not required.");
	}

	private Order newHeldOrder(User user, Event event, BigDecimal subtotal, int totalQty) {
		requireNonDropIn(event);
		boolean free = OrderTotals.claim(subtotal);
		BigDecimal fee = free || event.isFeeAbsorbed()
				? BigDecimal.ZERO
				: Util.platformFeeCoveringWhatsapp(subtotal, totalQty, props.platform().feePercentage(),
						props.platform().feeFixed(), props.platform().whatsappCost());
		BigDecimal levy = free ? BigDecimal.ZERO
				: PhaseMath.rightsLevy(event.isMusicRights() || "music".equals(event.getCategory())
						|| "nightlife".equals(event.getCategory()), subtotal);
		Order order = new Order();
		order.setUserId(user.getId());
		order.setEventId(event.getId());
		order.setStatus("held");
		order.setChannel("online");
		order.setSubtotal(Util.money(subtotal));
		order.setPlatformFee(fee);
		order.setRightsLevy(levy);
		order.setAddonsTotal(BigDecimal.ZERO);
		order.setCurrency(event.getCurrency() == null ? "ZAR" : event.getCurrency());
		order.setTotal(Util.money(subtotal.add(fee).add(levy)));
		order.setHoldExpiresAt(OffsetDateTime.now().plusSeconds(props.platform().holdSeconds()));
		order.setDiscountAmount(BigDecimal.ZERO);
		order.setCreditApplied(BigDecimal.ZERO);
		return orders.save(order);
	}

	private void rememberHold(UUID orderId, UUID eventId, int qty) {
		try {
			redis.opsForValue().set("hold:" + orderId, "1", Duration.ofSeconds(props.platform().holdSeconds()));
			redis.opsForValue().increment("holds:" + eventId, qty);
		} catch (Exception ignored) {
		}
	}

	private void audit(UUID eventId, UUID staffId, String action, String tender, BigDecimal amount, UUID orderId,
			UUID badgeId, String note) {
		DoorAudit row = new DoorAudit();
		row.setEventId(eventId);
		row.setStaffUserId(staffId);
		row.setAction(action);
		row.setTender(tender);
		row.setAmount(amount);
		row.setOrderId(orderId);
		row.setBadgeId(badgeId);
		row.setNote(note);
		audits.save(row);
	}

	private void refreshCapacity(Event event) {
		int cap = types.findByEventIdAndActiveTrueOrderBySortOrderAsc(event.getId()).stream()
				.mapToInt(TicketType::getQuantityTotal).sum();
		event.setTotalCapacity(cap);
		events.save(event);
	}

	private void refreshSoldOut(Event event) {
		boolean soldOut = types.findByEventIdAndActiveTrueOrderBySortOrderAsc(event.getId()).stream()
				.allMatch(t -> t.getQuantityAvailable() <= 0);
		event.setSoldOut(soldOut && event.getTotalCapacity() > 0);
		events.save(event);
	}

	private Map<String, Object> embedView(Event event, String webOrigin) {
		List<String> listed = listed(event.getId());
		String origin = webOrigin == null ? "" : webOrigin;
		Map<String, Object> m = new HashMap<>();
		m.put("eventId", event.getId());
		m.put("slug", event.getSlug());
		m.put("origins", listed);
		m.put("iframe", EmbedPolicy.iframe(origin, event.getSlug()));
		m.put("script", EmbedPolicy.script(origin, event.getSlug()));
		m.put("frameAncestors", EmbedPolicy.frameAncestors(listed));
		return m;
	}

	private List<String> listed(UUID eventId) {
		return origins.findByEventIdOrderByOriginAsc(eventId).stream().map(EmbedOrigin::getOrigin).toList();
	}

	private Event published(String slug) {
		Event event = catalog.publicEvent(slug, null);
		if (!"published".equals(event.getStatus())) {
			throw ApiException.notFound("Event not found");
		}
		return event;
	}

	private static String colour(Object raw) {
		if (raw == null) {
			return "#e4b93b";
		}
		String value = raw.toString().trim();
		if (value.matches("#[0-9a-fA-F]{3}") || value.matches("#[0-9a-fA-F]{6}")) {
			return value;
		}
		return "#e4b93b";
	}

	private static boolean bool(Object raw) {
		return raw != null && Boolean.parseBoolean(raw.toString());
	}

	private static String str(Map<String, Object> body, String key) {
		if (body == null || body.get(key) == null) {
			return null;
		}
		return body.get(key).toString();
	}

	private static List<String> stringList(Object raw) {
		List<String> out = new ArrayList<>();
		if (raw instanceof List<?> list) {
			for (Object item : list) {
				if (item != null && !item.toString().isBlank()) {
					out.add(item.toString());
				}
			}
		} else if (raw instanceof String text) {
			for (String line : text.split("\\r?\\n")) {
				if (!line.isBlank()) {
					out.add(line.trim());
				}
			}
		}
		return out;
	}
}

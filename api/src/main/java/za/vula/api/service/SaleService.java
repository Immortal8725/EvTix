package za.vula.api.service;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.admin.AdminService;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.User;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrderRepo;
import za.vula.api.repo.OrganizerFollowRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.repo.UserRepo;

/** Organiser sales on a ticket type, and the once-a-week "sale is on" message to people who opted in. */
@Service
public class SaleService {
	private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("EEE d MMM, HH:mm");
	private static final ZoneId SA = ZoneId.of("Africa/Johannesburg");

	private final TicketTypeRepo types;
	private final EventRepo events;
	private final CatalogService catalog;
	private final OrderRepo orders;
	private final OrganizerFollowRepo follows;
	private final UserRepo users;
	private final NotifyService notify;
	private final AdminService admin;

	public SaleService(TicketTypeRepo types, EventRepo events, CatalogService catalog, OrderRepo orders, OrganizerFollowRepo follows,
			UserRepo users, NotifyService notify, AdminService admin) {
		this.types = types;
		this.events = events;
		this.catalog = catalog;
		this.orders = orders;
		this.follows = follows;
		this.users = users;
		this.notify = notify;
		this.admin = admin;
	}

	private TicketType ownedType(User user, UUID typeId) {
		TicketType tt = types.findById(typeId).orElseThrow(() -> ApiException.notFound("Ticket type not found"));
		catalog.owned(user, tt.getEventId());
		return tt;
	}

	@Transactional
	public Map<String, Object> setSale(User user, UUID typeId, Map<String, Object> body) {
		TicketType tt = ownedType(user, typeId);
		Event e = events.findById(tt.getEventId()).orElseThrow();
		OffsetDateTime now = OffsetDateTime.now();
		if (!"published".equals(e.getStatus())) throw ApiException.bad("Publish the event before starting a sale");
		if (e.getEndDateTime() != null && !e.getEndDateTime().isAfter(now)) throw ApiException.bad("This event has ended");
		if (!tt.isActive()) throw ApiException.bad("That ticket type is off sale");
		String type = String.valueOf(body.getOrDefault("discountType", "percent"));
		BigDecimal value;
		Integer cap;
		OffsetDateTime starts;
		OffsetDateTime ends;
		try {
			value = new BigDecimal(String.valueOf(body.get("value")));
			cap = body.get("cap") == null || String.valueOf(body.get("cap")).isBlank() ? null : Integer.parseInt(String.valueOf(body.get("cap")));
			starts = body.get("startsAt") == null || String.valueOf(body.get("startsAt")).isBlank() ? now
					: OffsetDateTime.parse(String.valueOf(body.get("startsAt")));
			ends = OffsetDateTime.parse(String.valueOf(body.get("endsAt")));
		} catch (RuntimeException ex) {
			throw ApiException.bad("Check the discount, the limit and the start and end times");
		}
		if (e.getEndDateTime() != null && ends.isAfter(e.getEndDateTime())) ends = e.getEndDateTime();
		SaleRules.validate(tt.getPrice(), type, value, starts, ends, cap, now);
		tt.setSaleType(type);
		tt.setSaleValue(value);
		tt.setSaleStartsAt(starts);
		tt.setSaleEndsAt(ends);
		tt.setSaleCap(cap);
		tt.setSaleUsed(0);
		types.save(tt);
		admin.audit(user, "ticket.sale.set", "ticket_type", tt.getId(), Map.of("type", type, "value", value.toPlainString(),
				"startsAt", starts.toString(), "endsAt", ends.toString(), "cap", cap == null ? "" : cap.toString()));
		return view(tt, now);
	}

	@Transactional
	public Map<String, Object> endSale(User user, UUID typeId) {
		TicketType tt = ownedType(user, typeId);
		tt.setSaleType(null);
		tt.setSaleValue(null);
		tt.setSaleStartsAt(null);
		tt.setSaleEndsAt(null);
		tt.setSaleCap(null);
		types.save(tt);
		admin.audit(user, "ticket.sale.end", "ticket_type", tt.getId(), Map.of());
		return view(tt, OffsetDateTime.now());
	}

	private za.vula.api.privacy.ConsentService consentService;

	@org.springframework.beans.factory.annotation.Autowired
	void setConsentService(za.vula.api.privacy.ConsentService c) {
		this.consentService = c;
	}

	/** Opted-in followers and past buyers of this organiser. Only counts ever leave this class. */
	private List<User> audience(Event e) {
		Set<UUID> ids = new LinkedHashSet<>();
		follows.findByOrganizerId(e.getOrganizerId()).forEach(f -> ids.add(f.getUserId()));
		ids.addAll(orders.pastBuyerIds(e.getOrganizerId()));
		List<User> reachable = users.findAllById(ids).stream().filter(u -> u.isActive() && NotifyService.deliverOnWhatsApp(u)).toList();
		// POPIA s69: past customers unless they opted out; followers only with an explicit opt-in for this organiser.
		return consentService == null ? reachable : consentService.allowed(e.getOrganizerId(), reachable);
	}

	public Map<String, Object> audienceView(User user, UUID eventId) {
		Event e = catalog.owned(user, eventId);
		OffsetDateTime now = OffsetDateTime.now();
		Map<String, Object> m = new HashMap<>();
		m.put("reach", audience(e).size());
		m.put("canNotify", SaleRules.canNotify(e.getSaleNotifiedAt(), now));
		m.put("nextAllowedAt", SaleRules.canNotify(e.getSaleNotifiedAt(), now) ? null : SaleRules.nextNoticeAt(e.getSaleNotifiedAt()));
		m.put("lastNotifiedAt", e.getSaleNotifiedAt());
		return m;
	}

	@Transactional
	public Map<String, Object> notifySale(User user, UUID eventId) {
		Event e = catalog.owned(user, eventId);
		za.vula.api.listing.ExternalListing.requireSoldOnAzantix(e);
		OffsetDateTime now = OffsetDateTime.now();
		if (!SaleRules.canNotify(e.getSaleNotifiedAt(), now)) {
			throw ApiException.conflict("You can send one sale message per event per week. Next one from "
					+ SaleRules.nextNoticeAt(e.getSaleNotifiedAt()).atZoneSameInstant(SA).format(WHEN));
		}
		TicketType best = types.findByEventIdAndActiveTrueOrderBySortOrderAsc(e.getId()).stream()
				.filter(t -> SaleRules.active(t, now)).findFirst()
				.orElseThrow(() -> ApiException.bad("Start a sale before telling people about it"));
		BigDecimal sale = SaleRules.price(best, now);
		String body = "Sale on " + e.getTitle() + ": " + best.getName() + " now R" + sale.toPlainString() + " (was R"
				+ best.getPrice().setScale(2).toPlainString() + ") until " + best.getSaleEndsAt().atZoneSameInstant(SA).format(WHEN)
				+ ". Reply STOP to opt out.";
		List<User> people = audience(e);
		if (people.isEmpty()) {
			// Nobody has opted in yet: don't use up this week's message.
			return Map.of("sent", 0, "nextAllowedAt", "");
		}
		for (User u : people) notify.whatsapp(u, "ticket_sale", body);
		e.setSaleNotifiedAt(now);
		events.save(e);
		admin.audit(user, "ticket.sale.notify", "event", e.getId(), Map.of("count", people.size()));
		return Map.of("sent", people.size(), "nextAllowedAt", SaleRules.nextNoticeAt(now));
	}

	public static Map<String, Object> view(TicketType tt, OffsetDateTime now) {
		Map<String, Object> m = new HashMap<>();
		m.put("id", tt.getId());
		m.put("name", tt.getName());
		m.put("price", tt.getPrice());
		m.put("onSale", SaleRules.active(tt, now));
		m.put("salePrice", tt.getSaleType() == null ? null : SaleRules.salePrice(tt.getPrice(), tt.getSaleType(), tt.getSaleValue()));
		m.put("saleType", tt.getSaleType());
		m.put("saleValue", tt.getSaleValue());
		m.put("saleStartsAt", tt.getSaleStartsAt());
		m.put("saleEndsAt", tt.getSaleEndsAt());
		m.put("saleCap", tt.getSaleCap());
		m.put("saleUsed", tt.getSaleUsed());
		return m;
	}
}

package za.vula.api.refunds;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.security.AccessPolicy;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;
import za.vula.api.domain.Order;
import za.vula.api.domain.Refund;
import za.vula.api.domain.Ticket;
import za.vula.api.domain.User;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrderRepo;
import za.vula.api.repo.RefundRepo;
import za.vula.api.repo.TicketRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.service.AuthService;
import za.vula.api.service.CatalogService;
import za.vula.api.service.NotifyService;

/** Cancelling or moving an event, with the refunds that follow, and the buyer's refund tracker. */
@Service
public class EventChangeService {
	private final EventRepo events;
	private final OrderRepo orders;
	private final RefundRepo refunds;
	private final TicketRepo tickets;
	private final TicketTypeRepo types;
	private final CatalogService catalog;
	private final AuthService auth;
	private final NotifyService notify;
	private final NamedParameterJdbcTemplate db;
	private final za.vula.api.seo.IndexNowPinger indexNow;

	public EventChangeService(EventRepo events, OrderRepo orders, RefundRepo refunds, TicketRepo tickets, TicketTypeRepo types,
			CatalogService catalog, AuthService auth, NotifyService notify, NamedParameterJdbcTemplate db,
			za.vula.api.seo.IndexNowPinger indexNow) {
		this.events = events;
		this.orders = orders;
		this.refunds = refunds;
		this.tickets = tickets;
		this.types = types;
		this.catalog = catalog;
		this.auth = auth;
		this.notify = notify;
		this.db = db;
		this.indexNow = indexNow;
	}

	@Transactional
	public Map<String, Object> cancel(User user, UUID eventId, String reason) {
		Event e = catalog.owned(user, eventId);
		if ("cancelled".equals(e.getStatus())) throw ApiException.conflict("This event is already cancelled");
		if (e.getEndDateTime() != null && e.getEndDateTime().isBefore(OffsetDateTime.now())) {
			throw ApiException.bad("This event has already happened");
		}
		String why = reason == null || reason.isBlank() ? "Cancelled by the organiser" : reason.trim();
		e.setStatus("cancelled");
		e.setCancelledAt(OffsetDateTime.now());
		e.setCancelReason(why.length() > 500 ? why.substring(0, 500) : why);
		events.save(e);
		indexNow.eventChanged(e);
		int refunded = 0;
		BigDecimal cash = BigDecimal.ZERO;
		for (Order o : orders.findByEventIdOrderByCreatedAtDesc(eventId)) {
			if (!"paid".equals(o.getStatus())) continue;
			Refund r = refundFull(o, e, "event_cancelled", "Event cancelled: " + e.getCancelReason(), user.getId(), false);
			refunded++;
			cash = cash.add(r.getAmount());
		}
		// Nothing more goes to the organiser for this event until refunds are settled.
		int held = db.update("UPDATE payouts SET status = 'held', hold_reason = 'Event cancelled: refunds first' "
				+ "WHERE event_id = :e AND status IN ('pending','approved','scheduled')", new MapSqlParameterSource("e", eventId));
		Map<String, Object> out = new HashMap<>();
		out.put("status", "cancelled");
		out.put("ordersRefunded", refunded);
		out.put("cashRefunded", cash);
		out.put("payoutsHeld", held);
		out.put("refundsDueBy", RefundGuarantee.expectedBy(OffsetDateTime.now()));
		return out;
	}

	@Transactional
	public Map<String, Object> postpone(User user, UUID eventId, String newStartIso, String reason) {
		Event e = catalog.owned(user, eventId);
		if ("cancelled".equals(e.getStatus())) throw ApiException.bad("This event is cancelled");
		OffsetDateTime newStart;
		try {
			newStart = OffsetDateTime.parse(newStartIso);
		} catch (Exception ex) {
			throw ApiException.bad("Give the new date and time");
		}
		if (!newStart.isAfter(OffsetDateTime.now())) throw ApiException.bad("The new date must be in the future");
		OffsetDateTime oldStart = e.getStartDateTime();
		Duration shift = Duration.between(oldStart, newStart);
		if (e.getPostponedFrom() == null) e.setPostponedFrom(oldStart);
		e.setStartDateTime(newStart);
		if (e.getEndDateTime() != null) e.setEndDateTime(e.getEndDateTime().plus(shift));
		OffsetDateTime now = OffsetDateTime.now();
		e.setPostponedAt(now);
		e.setRefundWindowUntil(RefundGuarantee.postponeWindow(now, newStart));
		events.save(e);
		// The 20% reserve waits for the new date.
		db.update("UPDATE payouts SET scheduled_for = scheduled_for + make_interval(secs => :s), "
				+ "reserved_until = reserved_until + make_interval(secs => :s) "
				+ "WHERE event_id = :e AND kind = 'reserve' AND status = 'pending'",
				new MapSqlParameterSource().addValue("s", (double) shift.getSeconds()).addValue("e", eventId));
		int told = 0;
		for (Order o : orders.findByEventIdOrderByCreatedAtDesc(eventId)) {
			if (!"paid".equals(o.getStatus())) continue;
			User buyer = auth.require(o.getUserId());
			notify.whatsapp(buyer, "event_postponed", e.getTitle() + " moved to " + newStart.toLocalDate() + ". Your ticket still works. "
					+ "Prefer your money back? Take a full refund in the app by " + e.getRefundWindowUntil().toLocalDate() + ".");
			told++;
		}
		return Map.of("status", "postponed", "newStart", newStart, "refundWindowUntil", e.getRefundWindowUntil(), "buyersTold", told,
				"reason", reason == null ? "" : reason);
	}

	/** Buyer takes the full refund a postponement offers. */
	@Transactional
	public Map<String, Object> postponedRefund(User user, UUID orderId) {
		Order o = orders.findById(orderId).orElseThrow(() -> ApiException.notFound("Order not found"));
		if (!o.getUserId().equals(user.getId())) throw ApiException.forbidden("Not your order");
		if (!"paid".equals(o.getStatus())) throw ApiException.bad("Only a paid order can be refunded");
		Event e = events.findById(o.getEventId()).orElseThrow();
		if (!RefundGuarantee.postponedRefundOpen(e.getPostponedAt(), e.getRefundWindowUntil(), OffsetDateTime.now())) {
			throw ApiException.bad("The postponement refund window is closed");
		}
		for (Ticket t : tickets.findByOrderId(o.getId())) {
			if (t.getScanCount() > 0) throw ApiException.bad("A ticket on this order was already used");
			if ("valid".equals(t.getStatus()) && !t.getUserId().equals(user.getId())) {
				throw ApiException.bad("A ticket on this order was sent to someone else, so it cannot be refunded");
			}
		}
		Refund r = refundFull(o, e, "event_postponed", "Event postponed; buyer chose a refund", user.getId(), true);
		return view(r, e.getTitle());
	}

	Refund refundFull(Order o, Event e, String kind, String reason, UUID actor, boolean restock) {
		RefundGuarantee.Split split = RefundGuarantee.full(o.getTotal(), o.getCreditApplied());
		OffsetDateTime now = OffsetDateTime.now();
		Refund r = new Refund();
		r.setOrderId(o.getId());
		r.setRequestedBy(actor);
		r.setReason(reason);
		r.setKind(kind);
		r.setAmount(split.cash());
		r.setCreditAmount(split.credit());
		r.setStatus("approved");
		r.setProcessedAt(now);
		r.setExpectedBy(RefundGuarantee.expectedBy(now));
		r = refunds.save(r);
		if (split.credit().signum() > 0) auth.addWalletCredit(o.getUserId(), split.credit());
		o.setStatus("refunded");
		orders.save(o);
		for (Ticket t : tickets.findByOrderId(o.getId())) {
			t.setStatus("refunded");
			tickets.save(t);
			if (restock) {
				types.lockById(t.getTicketTypeId()).ifPresent(tt -> {
					tt.setQuantitySold(Math.max(0, tt.getQuantitySold() - 1));
					tt.setQuantityAvailable(tt.getQuantityAvailable() + 1);
					types.save(tt);
				});
			}
		}
		User buyer = auth.require(o.getUserId());
		notify.whatsapp(buyer, "refund_started", "Full refund on " + e.getTitle() + ": R" + split.cash()
				+ (split.credit().signum() > 0 ? " plus R" + split.credit() + " Azantix credit" : "")
				+ ", in your account by " + r.getExpectedBy().toLocalDate() + ". Track it under My refunds.");
		return r;
	}

	public Map<String, Object> mine(User user) {
		// One query each for orders, refunds and events, not one or two per order (was N+1, and loaded orders twice).
		List<Order> mine = orders.findByUserIdOrderByCreatedAtDesc(user.getId());
		Map<UUID, List<Refund>> refundsByOrder = new java.util.HashMap<>();
		Map<UUID, Event> eventById = new java.util.HashMap<>();
		if (!mine.isEmpty()) {
			for (Refund r : refunds.findByOrderIdIn(mine.stream().map(Order::getId).toList())) {
				refundsByOrder.computeIfAbsent(r.getOrderId(), k -> new ArrayList<>()).add(r);
			}
			for (Event e : events.findAllById(mine.stream().map(Order::getEventId).collect(java.util.stream.Collectors.toSet()))) {
				eventById.put(e.getId(), e);
			}
		}
		List<Map<String, Object>> out = new ArrayList<>();
		for (Order o : mine) {
			List<Refund> rs = refundsByOrder.getOrDefault(o.getId(), List.of());
			if (rs.isEmpty()) continue;
			String title = java.util.Optional.ofNullable(eventById.get(o.getEventId())).map(Event::getTitle).orElse("");
			for (Refund r : rs) out.add(view(r, title));
		}
		List<Map<String, Object>> offers = new ArrayList<>();
		OffsetDateTime now = OffsetDateTime.now();
		for (Order o : mine) {
			if (!"paid".equals(o.getStatus())) continue;
			java.util.Optional.ofNullable(eventById.get(o.getEventId())).ifPresent(e -> {
				if (RefundGuarantee.postponedRefundOpen(e.getPostponedAt(), e.getRefundWindowUntil(), now)) {
					offers.add(Map.of("orderId", o.getId(), "event", e.getTitle(), "newStart", e.getStartDateTime(),
							"refundUntil", e.getRefundWindowUntil(), "amount", o.getTotal()));
				}
			});
		}
		return Map.of("refunds", out, "postponedOffers", offers, "promiseBusinessDays", RefundGuarantee.PAY_WITHIN_BUSINESS_DAYS);
	}

	/** Super admin records that the money actually left (bank reference or provider id). */
	@Transactional
	public Map<String, Object> markPaid(User actor, UUID refundId, String reference) {
		if (!AccessPolicy.isAdmin(actor.getRole())) throw ApiException.forbidden("Admins only");
		Refund r = refunds.findById(refundId).orElseThrow(() -> ApiException.notFound("Refund not found"));
		if (!"approved".equals(r.getStatus())) throw ApiException.bad("Only an approved refund can be marked paid");
		r.setStatus("paid");
		r.setPaidAt(OffsetDateTime.now());
		r.setReference(reference == null ? "" : reference.trim());
		refunds.save(r);
		Order o = orders.findById(r.getOrderId()).orElseThrow();
		String title = events.findById(o.getEventId()).map(Event::getTitle).orElse("your event");
		notify.whatsapp(auth.require(o.getUserId()), "refund_paid", "Your R" + r.getAmount() + " refund for " + title + " has been paid.");
		return view(r, title);
	}

	static Map<String, Object> view(Refund r, String eventTitle) {
		Map<String, Object> m = new HashMap<>();
		m.put("id", r.getId());
		m.put("orderId", r.getOrderId());
		m.put("event", eventTitle);
		m.put("kind", r.getKind());
		m.put("status", r.getStatus());
		m.put("amount", r.getAmount());
		m.put("credit", r.getCreditAmount());
		m.put("expectedBy", r.getExpectedBy());
		m.put("paidAt", r.getPaidAt());
		m.put("reason", r.getReason());
		m.put("timeline", RefundGuarantee.timeline(r.getStatus(), r.getCreatedAt(), r.getExpectedBy(), r.getPaidAt()));
		return m;
	}
}

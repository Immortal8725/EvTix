package za.vula.api.service;

import za.vula.api.security.AccessPolicy;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.campus.CampusAccess;
import za.vula.api.campus.OrderTotals;
import za.vula.api.common.ApiException;
import za.vula.api.common.PhoneMask;
import za.vula.api.common.SplitAccess;
import za.vula.api.common.WebOrigin;
import za.vula.api.common.PhaseMath;
import za.vula.api.common.Util;
import za.vula.api.config.VulaProperties;
import za.vula.api.events.DomainEvents;
import za.vula.api.payments.PaymentCheckout;
import za.vula.api.payments.PaymentGateway;
import za.vula.api.payments.PaymentRail;
import za.vula.api.payments.PaymentRails;
import za.vula.api.domain.Event;
import za.vula.api.domain.Seat;
import za.vula.api.organiser.SealRules;
import za.vula.api.domain.GroupBooking;
import za.vula.api.domain.GroupMember;
import za.vula.api.domain.Order;
import za.vula.api.domain.OrderItem;
import za.vula.api.domain.Organizer;
import za.vula.api.domain.Payment;
import za.vula.api.domain.Payout;
import za.vula.api.domain.Refund;
import za.vula.api.domain.Ticket;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.User;
import za.vula.api.domain.WaitlistEntry;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.GroupBookingRepo;
import za.vula.api.repo.GroupMemberRepo;
import za.vula.api.repo.OrderItemRepo;
import za.vula.api.repo.OrderRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.PaymentRepo;
import za.vula.api.repo.PayoutRepo;
import za.vula.api.repo.RefundRepo;
import za.vula.api.repo.SeatRepo;
import za.vula.api.repo.TicketRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.repo.WaitlistRepo;

@Service
public class CommerceService {
	private static final DateTimeFormatter HUMAN = DateTimeFormatter.ofPattern("EEE d MMM yyyy, HH:mm");
	private final OrderRepo orders;
	private final OrderItemRepo items;
	private final TicketRepo tickets;
	private final TicketTypeRepo types;
	private final EventRepo events;
	private final PaymentRepo payments;
	private final WaitlistRepo waitlist;
	private final GroupBookingRepo groups;
	private final GroupMemberRepo members;
	private final RefundRepo refunds;
	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.affiliates.AffiliateLedger affiliateLedger;
	private final PayoutRepo payouts;
	private final OrganizerRepo organizers;
	private final NotifyService notify;
	private final AuthService auth;
	private final VulaProperties props;
	private final StringRedisTemplate redis;
	private final GrowthService growth;
	private final PaymentGateway paymentsGateway;
	private final DomainEvents domainEvents;
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	private org.springframework.context.ApplicationEventPublisher springEvents;

	private void publishFunnel(Object event) {
		if (springEvents != null) {
			springEvents.publishEvent(event);
		}
	}
	private final QueueService queue;
	private final SeatRepo seats;
	private final UserRepo users;

	@org.springframework.beans.factory.annotation.Autowired(required = false)
	private za.vula.api.repo.SeatSectionRepo seatSections;

	private za.vula.api.insurance.InsuranceService insurance;

	@org.springframework.beans.factory.annotation.Autowired(required = false)
	void setInsurance(@org.springframework.context.annotation.Lazy za.vula.api.insurance.InsuranceService insurance) {
		this.insurance = insurance;
	}

	public CommerceService(OrderRepo orders, OrderItemRepo items, TicketRepo tickets, TicketTypeRepo types,
			EventRepo events, PaymentRepo payments, WaitlistRepo waitlist, GroupBookingRepo groups,
			GroupMemberRepo members, RefundRepo refunds, PayoutRepo payouts, OrganizerRepo organizers,
			NotifyService notify, AuthService auth, VulaProperties props, StringRedisTemplate redis,
			GrowthService growth, PaymentGateway paymentsGateway, DomainEvents domainEvents, QueueService queue,
			SeatRepo seats, UserRepo users) {
		this.orders = orders;
		this.items = items;
		this.tickets = tickets;
		this.types = types;
		this.events = events;
		this.payments = payments;
		this.waitlist = waitlist;
		this.groups = groups;
		this.members = members;
		this.refunds = refunds;
		this.payouts = payouts;
		this.organizers = organizers;
		this.notify = notify;
		this.auth = auth;
		this.props = props;
		this.redis = redis;
		this.growth = growth;
		this.paymentsGateway = paymentsGateway;
		this.domainEvents = domainEvents;
		this.queue = queue;
		this.seats = seats;
		this.users = users;
	}

	@org.springframework.beans.factory.annotation.Autowired(required = false)
	@org.springframework.context.annotation.Lazy
	private za.vula.api.follow.FollowService followerPresale;

	@org.springframework.beans.factory.annotation.Autowired(required = false)
	private za.vula.api.repo.StudentProfileRepo studentProfiles;

	static void requireCampusAudience(User user, Event event) {
		if (!CampusAccess.visible(event.isStudentGated(), event.getCampus(), user != null && user.isCampusVerified(),
				user == null ? null : user.getCampus())) {
			throw ApiException.notFound("Event not found");
		}
	}

	/** Students-only events: a verified student profile is required (server-side) before claiming or buying. */
	void requireStudentProfile(User user, Event event) {
		if (!event.isStudentGated()) return;
		var p = studentProfiles == null ? null : studentProfiles.findById(user.getId()).orElse(null);
		boolean emailOk = p != null && p.getUniEmail() != null && user.isCampusVerified()
				&& p.getUniEmail().equalsIgnoreCase(user.getCampusEmail());
		String block = za.vula.api.attendance.AttendanceRules.studentBlock(true, user.isCampusVerified(),
				p == null ? null : p.getStudentNumber(), emailOk);
		if (block != null) throw ApiException.forbidden(block);
	}

	@Transactional
	public Map<String, Object> createOrder(User user, UUID eventId, List<Map<String, Object>> cart, UUID groupMemberId) {
		return createOrder(user, eventId, cart, groupMemberId, null);
	}

	@Transactional
	public Map<String, Object> createOrder(User user, UUID eventId, List<Map<String, Object>> cart, UUID groupMemberId,
			String trackingCode) {
		Event event = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		requireCampusAudience(user, event);
		if (!"published".equals(event.getStatus())) {
			throw ApiException.bad("This event is not on sale");
		}
		za.vula.api.listing.ExternalListing.requireSoldOnAzantix(event);
		requireStudentProfile(user, event);
		queue.requireAdmitted(user, event);
		if (followerPresale != null) followerPresale.requireMayBuy(user, event);
		if (cart == null || cart.isEmpty()) {
			throw ApiException.bad("Select tickets first");
		}
		int totalQty = 0;
		BigDecimal subtotal = BigDecimal.ZERO;
		BigDecimal saleSavings = BigDecimal.ZERO;
		OffsetDateTime priceAt = OffsetDateTime.now();
		List<Held> held = new ArrayList<>();
		cart = za.vula.api.ops.LockOrder.sortByType(cart);
		for (Map<String, Object> line : cart) {
			UUID typeId = UUID.fromString(line.get("ticketTypeId").toString());
			int qty = Integer.parseInt(line.get("quantity").toString());
			if (qty <= 0) continue;
			TicketType tt = types.lockById(typeId).orElseThrow(() -> ApiException.notFound("Ticket type not found"));
			if (!tt.getEventId().equals(eventId)) {
				throw ApiException.bad("Ticket does not belong to this event");
			}
			if (!tt.isActive()) throw ApiException.bad("That ticket type is no longer on sale");
			if (HouseService.SEATED.equals(tt.getDescription())) {
				throw ApiException.bad("Choose a seat on the map");
			}
			if (tt.isStudentOnly() && !user.isCampusVerified()) {
				throw ApiException.forbidden("Student tickets need a verified university email — open Campus");
			}
			if (qty > tt.getMaxPerOrder()) {
				throw ApiException.bad(tt.getName() + " is limited to " + tt.getMaxPerOrder() + " per order");
			}
			if (tt.getQuantityAvailable() < qty) {
				throw ApiException.conflict(tt.getName() + " does not have " + qty + " tickets left");
			}
			if (waitlistService != null) {
				waitlistService.guardPrimary(tt, user.getId(), qty);
				waitlistService.claimed(user.getId(), tt.getId());
			}
			tt.setQuantityAvailable(tt.getQuantityAvailable() - qty);
			tt.setQuantityHeld(tt.getQuantityHeld() + qty);
			types.save(tt);
			totalQty += qty;
			SaleRules.Line priced = SaleRules.line(tt, qty, priceAt);
			if (priced.saleQty() > 0) {
				tt.setSaleUsed(tt.getSaleUsed() + priced.saleQty());
				types.save(tt);
			}
			subtotal = subtotal.add(priced.total());
			saleSavings = saleSavings.add(priced.savings());
			held.add(new Held(tt, qty, priced.unit(), priced.total(), priced.saleQty(), priced.fullUnit()));
		}
		if (totalQty == 0) {
			throw ApiException.bad("Select at least one ticket");
		}
		if (totalQty > props.platform().maxTicketsPerOrder()) {
			throw ApiException.bad("Max " + props.platform().maxTicketsPerOrder() + " tickets per order");
		}
		boolean free = OrderTotals.claim(subtotal);
		BigDecimal fee = free || event.isFeeAbsorbed()
				? BigDecimal.ZERO
				: Util.platformFeeCoveringWhatsapp(subtotal, totalQty, props.platform().feePercentage(),
						props.platform().feeFixed(), props.platform().whatsappCost());
		BigDecimal levy = free ? BigDecimal.ZERO : PhaseMath.rightsLevy(event.isMusicRights() || "music".equals(event.getCategory())
				|| "nightlife".equals(event.getCategory()), subtotal);
		Order order = new Order();
		order.setUserId(user.getId());
		order.setEventId(eventId);
		order.setStatus("held");
		order.setSubtotal(Util.money(subtotal));
		order.setPlatformFee(fee);
		order.setRightsLevy(levy);
		order.setAddonsTotal(BigDecimal.ZERO);
		order.setCurrency(event.getCurrency() == null ? "ZAR" : event.getCurrency());
		order.setTotal(Util.money(subtotal.add(fee).add(levy)));
		order.setHoldExpiresAt(OffsetDateTime.now().plusSeconds(props.platform().holdSeconds()));
		order.setDiscountAmount(BigDecimal.ZERO);
		order.setSaleSavings(Util.money(saleSavings));
		order.setDiscountSource(saleSavings.signum() > 0 ? "sale" : null);
		order.setCreditApplied(BigDecimal.ZERO);
		if (trackingCode != null && !trackingCode.isBlank()) {
			order.setTrackingCode(trackingCode.trim());
		}
		order = orders.save(order);
		publishFunnel(new za.vula.api.checkout.CheckoutFunnelEvents.Started(order.getId()));
		for (Held h : held) {
			OrderItem item = new OrderItem();
			item.setOrderId(order.getId());
			item.setTicketTypeId(h.type.getId());
			item.setQuantity(h.qty);
			item.setUnitPrice(h.unit);
			item.setTotalPrice(h.line);
			item.setSaleQuantity(h.saleQty);
			item.setFullUnitPrice(h.fullUnit);
			items.save(item);
		}
		try {
			redis.opsForValue().set("hold:" + order.getId(), "1", Duration.ofSeconds(props.platform().holdSeconds()));
			redis.opsForValue().increment("holds:" + eventId, totalQty);
		} catch (Exception ignored) {
		}
		return orderView(order, user);
	}

	@Transactional
	public Map<String, Object> pay(User user, UUID orderId, String method) {
		Order order = ownedOrder(user, orderId);
		releaseIfExpired(order);
		if (!"held".equals(order.getStatus()) && !"payment_pending".equals(order.getStatus())) {
			throw ApiException.bad("This order cannot be paid");
		}
		if (OrderTotals.claim(order.getTotal())) {
			throw ApiException.bad("This order is free. Claim the tickets instead of paying.");
		}
		Event event = events.findById(order.getEventId()).orElseThrow(() -> ApiException.notFound("Event not found"));
		if (!PaymentRails.allows(method, event.getCountry())) {
			throw ApiException.bad("That payment method is not available for this event");
		}
		PaymentRail rail = PaymentRail.of(method, order.getCurrency() == null ? event.getCurrency() : order.getCurrency());
		if (!paymentsGateway.isLive(rail)) {
			return PaymentCheckout.unconfigured(order.getId(), rail);
		}
		order.setPaymentMethod(method);
		order.setStatus("payment_pending");
		orders.save(order);
		try {
			return paymentsGateway.initiate(user, order, method);
		} catch (RuntimeException e) {
			order.setStatus("held");
			orders.save(order);
			throw e;
		}
	}

	@Transactional
	public Map<String, Object> claim(User user, UUID orderId) {
		Order order = ownedOrder(user, orderId);
		releaseIfExpired(order);
		if ("claimed".equals(order.getStatus())) {
			return orderView(order, user);
		}
		if (!"held".equals(order.getStatus())) {
			throw ApiException.bad("This order cannot be claimed");
		}
		if (!OrderTotals.claim(order.getTotal())) {
			throw ApiException.bad("This order needs payment");
		}
		order.setPaymentMethod("claim");
		return fulfil(order, "claimed", false);
	}

	private Order ownedOrder(User user, UUID orderId) {
		Order order = orders.findById(orderId).orElseThrow(() -> ApiException.notFound("Order not found"));
		if (!order.getUserId().equals(user.getId()) && !AccessPolicy.isAdmin(user.getRole())) {
			throw ApiException.forbidden("Not your order");
		}
		return order;
	}

	@Transactional
	public Map<String, Object> completePayment(UUID orderId, boolean success, String reason) {
		Order order = orders.findById(orderId).orElseThrow(() -> ApiException.notFound("Order not found"));
		if ("resale".equals(order.getChannel()) || order.getResaleListingId() != null) {
			if (order.getResaleListingId() == null) {
				throw ApiException.bad("Resale order is missing its listing");
			}
			Map<String, Object> result = growth.completeResale(order.getResaleListingId(), success);
			order.setStatus(success ? "resold" : "failed");
			orders.save(order);
			publishFunnel(new za.vula.api.checkout.CheckoutFunnelEvents.Settled(orderId, success, null, null,
					success ? null : reason, null));
			return result;
		}
		if (success) {
			Map<String, Object> paid = markPaid(order);
			publishFunnel(new za.vula.api.checkout.CheckoutFunnelEvents.Settled(orderId, true, null, null, null, null));
			return paid;
		}
		order.setStatus("failed");
		orders.save(order);
		releaseInventory(order);
		User user = auth.require(order.getUserId());
		String followUp = props.publicWeb() == null || props.publicWeb().isBlank() ? ""
				: " How would you have liked to pay? Tell us (optional): "
						+ props.publicWeb().replaceAll("/+$", "") + "/orders/" + order.getId() + "?followup=1";
		notify.whatsapp(user, "payment_failed",
				"Payment failed for your Azantix order. Tickets were released. You can try again from the event page." + followUp);
		publishFunnel(new za.vula.api.checkout.CheckoutFunnelEvents.Settled(orderId, false, null, null, reason, null));
		offerWaitlistSkip(order);
		return Map.of("status", "failed", "reason", reason == null ? "Payment failed" : reason);
	}

	@Transactional
	public Map<String, Object> markPaid(Order order) {
		if ("paid".equals(order.getStatus()) || "claimed".equals(order.getStatus())) {
			return orderView(order, auth.require(order.getUserId()));
		}
		return fulfil(order, "paid", true);
	}

	private Map<String, Object> fulfil(Order order, String status, boolean paidSettlement) {
		if ("failed".equals(order.getStatus()) || "expired".equals(order.getStatus())) {
			throw ApiException.bad("Order already released");
		}
		if (!"held".equals(order.getStatus()) && !"payment_pending".equals(order.getStatus())) {
			throw ApiException.bad("This order cannot be completed");
		}
		order.setStatus(status);
		if (paidSettlement) {
			order.setPaymentCompletedAt(OffsetDateTime.now());
		}
		orders.save(order);
		if (paidSettlement && insurance != null) {
			insurance.bindIfQuoted(order.getId());
		}
		Event event = events.findById(order.getEventId()).orElseThrow();
		if (paidSettlement) {
			for (Payment p : payments.findByOrderId(order.getId())) {
				p.setStatus("completed");
				p.setUpdatedAt(OffsetDateTime.now());
				payments.save(p);
			}
		}
		List<Ticket> issued = new ArrayList<>();
		for (OrderItem item : items.findByOrderId(order.getId())) {
			TicketType tt = types.lockById(item.getTicketTypeId()).orElseThrow();
			tt.setQuantityHeld(Math.max(0, tt.getQuantityHeld() - item.getQuantity()));
			tt.setQuantitySold(tt.getQuantitySold() + item.getQuantity());
			types.save(tt);
			for (int i = 0; i < item.getQuantity(); i++) {
				Ticket t = new Ticket();
				t.setOrderId(order.getId());
				t.setOrderItemId(item.getId());
				t.setTicketTypeId(item.getTicketTypeId());
				t.setEventId(order.getEventId());
				t.setUserId(order.getUserId());
				t.setBookingReference(Util.bookingRef());
				t.setStatus("valid");
				t.setQrSeed(Util.randomHex(16));
				t.setNfcUid(PhaseMath.nfcUid(t.getBookingReference()));
				t.setUnsealsAt(SealRules.unsealsAt(event.getStartDateTime(), event.getSealHoursBefore()));
				if (order.getBuyerName() != null && !order.getBuyerName().isBlank()) {
					t.setHolderName(order.getBuyerName());
				}
				issued.add(tickets.save(t));
			}
		}
		assignSeats(order, issued);
		refreshSoldOut(order.getEventId());
		User user = auth.require(order.getUserId());
		String refs = issued.stream().map(Ticket::getBookingReference).reduce((a, b) -> a + ", " + b).orElse("");
		String msg = "🎫 Booking confirmed!\n\nHi " + user.displayName() + "! Your tickets are ready.\n\n"
				+ event.getTitle() + "\n"
				+ event.getStartDateTime().format(HUMAN) + "\n"
				+ event.getVenueName() + ", " + event.getCity() + "\n"
				+ issued.size() + " ticket(s)\nRef: " + refs + "\n\nShow your QR at the gate. See you there."
				+ (user.getBackupCodeHash() != null ? "\nLost phone? Show your ID and say your backup code at the gate."
						: "\nLost phone cover: add your ID and get a backup code under Account > Lost phone entry.");
		notify.whatsapp(user, "ticket_confirmation", msg, Map.of(
				"1", user.displayName(),
				"2", event.getTitle(),
				"3", refs));
		notify.email(user, "ticket_confirmation", msg);
		domainEvents.emit(DomainEvents.TICKET_PURCHASED, Map.of(
				"eventId", event.getId().toString(),
				"orderId", order.getId().toString(),
				"amount", order.getTotal(),
				"currency", order.getCurrency() == null ? "ZAR" : order.getCurrency(),
				"tickets", issued.size()));
		if (paidSettlement) {
			schedulePayout(event, order);
			growth.onOrderPaid(order, user);
		}
		members.findByOrderId(order.getId()).ifPresent(m -> {
			m.setStatus(paidSettlement ? "paid" : "claimed");
			if (!issued.isEmpty()) {
				m.setTicketId(issued.get(0).getId());
			}
			m.setUserId(user.getId());
			members.save(m);
		});
		try {
			redis.delete("hold:" + order.getId());
		} catch (Exception ignored) {
		}
		return orderView(order, user);
	}

	@Transactional
	public void releaseExpired() {
		for (Order order : orders.findTop200ByStatusAndHoldExpiresAtBeforeOrderByHoldExpiresAtAsc("held", OffsetDateTime.now())) {
			releaseIfExpired(order);
		}
		for (Order order : orders.findTop200ByStatusAndHoldExpiresAtBeforeOrderByHoldExpiresAtAsc("payment_pending", OffsetDateTime.now())) {
			order.setStatus("failed");
			orders.save(order);
			releaseInventory(order);
			if (order.getResaleListingId() != null) {
				growth.completeResale(order.getResaleListingId(), false);
			}
		}
	}

	@Scheduled(fixedDelay = 15000)
	@Transactional
	public void reapHolds() {
		releaseExpired();
	}

	private void releaseIfExpired(Order order) {
		if (("held".equals(order.getStatus()) || "payment_pending".equals(order.getStatus()))
				&& order.getHoldExpiresAt().isBefore(OffsetDateTime.now())) {
			order.setStatus("expired");
			orders.save(order);
			releaseInventory(order);
			if (order.getResaleListingId() != null) {
				growth.completeResale(order.getResaleListingId(), false);
			}
			notifyWaitlist(order.getEventId());
		}
	}

	private void releaseInventory(Order order) {
		for (OrderItem item : items.findByOrderId(order.getId())) {
			types.lockById(item.getTicketTypeId()).ifPresent(tt -> {
				tt.setQuantityHeld(Math.max(0, tt.getQuantityHeld() - item.getQuantity()));
				tt.setQuantityAvailable(tt.getQuantityAvailable() + item.getQuantity());
				tt.setSaleUsed(Math.max(0, tt.getSaleUsed() - item.getSaleQuantity()));
				types.save(tt);
			});
		}
		for (Seat seat : seats.findByHoldOrderId(order.getId())) {
			if ("held".equals(seat.getStatus())) {
				seat.setStatus("available");
				seat.setHoldOrderId(null);
				seat.setHoldExpiresAt(null);
				seat.setTicketId(null);
				seats.save(seat);
			}
		}
		refreshSoldOut(order.getEventId());
	}

	private void assignSeats(Order order, List<Ticket> issued) {
		int i = 0;
		for (Seat seat : seats.findByHoldOrderId(order.getId())) {
			seat.setStatus("sold");
			seat.setHoldExpiresAt(null);
			if (i < issued.size()) {
				Ticket ticket = issued.get(i++);
				seat.setTicketId(ticket.getId());
				ticket.setSeatId(seat.getId());
				String kind = seatSections == null ? za.vula.api.organiser.SeatPlan.ROWS
						: seatSections.findById(seat.getSectionId()).map(sec -> za.vula.api.organiser.SeatPlan.kindOf(sec.getLayout()))
								.orElse(za.vula.api.organiser.SeatPlan.ROWS);
				ticket.setSeatLabel(za.vula.api.organiser.SeatPlan.seatLabel(kind, seat.getRowLabel(), seat.getSeatNumber()));
				tickets.save(ticket);
			}
			seats.save(seat);
		}
	}

	private void refreshSoldOut(UUID eventId) {
		Event e = events.findById(eventId).orElseThrow();
		boolean sold = types.findByEventIdAndActiveTrueOrderBySortOrderAsc(eventId).stream()
				.allMatch(t -> t.getQuantityAvailable() <= 0);
		e.setSoldOut(sold);
		events.save(e);
	}

	@Transactional
	public Map<String, Object> joinWaitlist(User user, UUID ticketTypeId) {
		TicketType tt = types.findById(ticketTypeId).orElseThrow(() -> ApiException.notFound("Ticket type not found"));
		Event e = events.findById(tt.getEventId()).orElseThrow(() -> ApiException.notFound("Event not found"));
		requireCampusAudience(user, e);
		requireStudentProfile(user, e);
		if (tt.getQuantityAvailable() > 0) {
			throw ApiException.bad("Tickets are still available — buy instead of joining the waitlist");
		}
		if (tt.isStudentOnly() && !user.isCampusVerified()) {
			throw ApiException.forbidden("Student tickets need a verified university email");
		}
		waitlist.findByUserIdAndTicketTypeIdAndStatus(user.getId(), ticketTypeId, "waiting").ifPresent(w -> {
			throw ApiException.conflict("You are already on this waitlist");
		});
		int pos = (int) waitlist.countByTicketTypeIdAndStatus(ticketTypeId, "waiting") + 1;
		WaitlistEntry w = new WaitlistEntry();
		w.setUserId(user.getId());
		w.setTicketTypeId(ticketTypeId);
		w.setEventId(tt.getEventId());
		w.setPosition(pos);
		w.setStatus("waiting");
		waitlist.save(w);
		notify.whatsapp(user, "waitlist_joined",
				"You're #" + pos + " on the waitlist for " + e.getTitle() + " (" + tt.getName() + "). We'll WhatsApp you if a ticket frees up.");
		return Map.of("position", pos, "ticketTypeId", ticketTypeId, "status", "waiting");
	}

	private void notifyWaitlist(UUID eventId) {
		if (waitlistService != null) {
			waitlistService.offerFreed(eventId);
		}
	}

	private void offerWaitlistSkip(Order order) {
		notifyWaitlist(order.getEventId());
	}

	@Transactional
	@SuppressWarnings("unchecked")
	public Map<String, Object> createGroup(User leader, UUID eventId, UUID ticketTypeId, int total, List<String> phones,
			int deadlineHours) {
		Event event = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		requireCampusAudience(leader, event);
		if (!"published".equals(event.getStatus())) throw ApiException.bad("This event is not on sale");
		za.vula.api.listing.ExternalListing.requireSoldOnAzantix(event);
		requireStudentProfile(leader, event);
		if (total < 2) throw ApiException.bad("Split pay needs at least 2 tickets");
		TicketType tt = types.lockById(ticketTypeId).orElseThrow(() -> ApiException.notFound("Ticket type not found"));
		if (!tt.isActive()) throw ApiException.bad("That ticket type is no longer on sale");
		if (!eventId.equals(tt.getEventId())) throw ApiException.bad("Ticket does not belong to this event");
		if (tt.isStudentOnly() && !leader.isCampusVerified()) {
			throw ApiException.forbidden("Student tickets need a verified university email");
		}
		if (tt.getQuantityAvailable() < total) {
			throw ApiException.conflict("Not enough tickets left for this group");
		}
		tt.setQuantityAvailable(tt.getQuantityAvailable() - total);
		tt.setQuantityHeld(tt.getQuantityHeld() + total);
		types.save(tt);
		GroupBooking g = new GroupBooking();
		g.setLeaderUserId(leader.getId());
		g.setEventId(eventId);
		g.setTicketTypeId(ticketTypeId);
		g.setTotalTickets(total);
		g.setStatus("open");
		g.setPaymentDeadline(OffsetDateTime.now().plusHours(deadlineHours <= 0 ? 24 : deadlineHours));
		g = groups.save(g);
		List<String> invites = new ArrayList<>();
		invites.add(leader.getPhone());
		if (phones != null) {
			for (String p : phones) {
				invites.add(Util.normalizePhone(p));
			}
		}
		while (invites.size() < total) {
			invites.add("unassigned");
		}
		BigDecimal due = shareDue(event, tt);
		String url = WebOrigin.join(props.publicWeb(), "/split/" + g.getId());
		String text = leader.displayName() + " invited you to split tickets for "
				+ (event.isStudentGated() ? "a campus event" : event.getTitle())
				+ ". Your share is R" + Util.money(due) + ". Pay before "
				+ g.getPaymentDeadline().format(HUMAN) + ": " + url;
		for (int i = 0; i < total; i++) {
			GroupMember m = new GroupMember();
			m.setGroupBookingId(g.getId());
			m.setInvitedPhone(invites.get(i));
			m.setStatus("invited");
			m.setPaymentWindowEnd(g.getPaymentDeadline());
			if (i == 0) {
				m.setUserId(leader.getId());
			}
			members.save(m);
			if (i > 0 && !PhoneMask.openSeat(invites.get(i))) {
				users.findByPhone(invites.get(i)).ifPresent(invitee -> notify.whatsapp(invitee, "group_invite", text));
			}
		}
		Map<String, Object> view = groupView(g, leader);
		view.put("shareUrl", url);
		view.put("shareText", text);
		return view;
	}

	private BigDecimal shareDue(Event event, TicketType tt) {
		BigDecimal share = tt.getPrice();
		if (event.isFeeAbsorbed() || share.signum() == 0) {
			return Util.money(share);
		}
		BigDecimal fee = Util.platformFeeCoveringWhatsapp(share, 1, props.platform().feePercentage(),
				props.platform().feeFixed(), props.platform().whatsappCost());
		return Util.money(share.add(fee));
	}

	@Transactional
	public Map<String, Object> payGroupShare(User user, UUID groupId, UUID memberId) {
		GroupBooking g = groups.findById(groupId).orElseThrow(() -> ApiException.notFound("Group not found"));
		Event event = events.findById(g.getEventId()).orElseThrow(() -> ApiException.notFound("Event not found"));
		requireCampusAudience(user, event);
		GroupMember member = members.findByIdAndGroupBookingId(memberId, groupId)
				.orElseThrow(() -> ApiException.notFound("Invite not found"));
		if ("paid".equals(member.getStatus())) {
			throw ApiException.conflict("Already paid");
		}
		if (!za.vula.api.split.SplitDeadlineRules.canStillPay(g.getStatus(), member.getStatus(), g.getPaymentDeadline(),
				member.getCircleOfferUntil(), OffsetDateTime.now())) {
			throw ApiException.conflict("This seat is no longer held for the split");
		}
		boolean groupHolds = true;
		if (member.getOrderId() != null) {
			Order previous = orders.findById(member.getOrderId()).orElse(null);
			if (previous != null && za.vula.api.split.SplitDeadlineRules.orderLive(previous.getStatus())) {
				throw ApiException.conflict("A payment for this seat is already in progress");
			}
			// The earlier attempt lapsed and its seat went back to stock, so this order takes from stock again.
			groupHolds = false;
		}
		if (!SplitAccess.canPay(user.getId(), g.getLeaderUserId(), member.getUserId(), member.getInvitedPhone(), user.getPhone())) {
			throw ApiException.forbidden("Only the invited person can pay this share");
		}
		boolean open = PhoneMask.openSeat(member.getInvitedPhone());
		boolean mine = user.getId().equals(member.getUserId()) || SplitAccess.samePhone(user.getPhone(), member.getInvitedPhone());
		if (open || mine) {
			member.setUserId(user.getId());
			if (open) {
				member.setInvitedPhone(user.getPhone());
			}
		}
		TicketType tt = types.findById(g.getTicketTypeId()).orElseThrow();
		Map<String, Object> line = new HashMap<>();
		line.put("ticketTypeId", tt.getId().toString());
		line.put("quantity", "1");
		// inventory already held at group level — create a zero-hold order by temporarily bumping available
		if (groupHolds) {
			tt = types.lockById(tt.getId()).orElseThrow();
			tt.setQuantityAvailable(tt.getQuantityAvailable() + 1);
			tt.setQuantityHeld(Math.max(0, tt.getQuantityHeld() - 1));
			types.save(tt);
		}
		Map<String, Object> order = createOrder(user, g.getEventId(), List.of(line), memberId);
		UUID orderId = UUID.fromString(order.get("id").toString());
		member.setOrderId(orderId);
		members.save(member);
		return pay(user, orderId, "eft");
	}

	@Transactional
	public void attachGroupTicket(Order order) {
		members.findByGroupBookingId(order.getGroupBookingId() == null ? UUID.fromString("00000000-0000-0000-0000-000000000000") : order.getGroupBookingId());
	}

	/** A buyer can't refund an order once a ticket on it went to someone else or was scanned. */
	static boolean blocksBuyerRefund(UUID buyer, Ticket t) {
		boolean givenAway = "valid".equals(t.getStatus()) && !buyer.equals(t.getUserId());
		return givenAway || "used".equals(t.getStatus());
	}

	@Transactional
	public Map<String, Object> refundOrder(User actor, UUID orderId, String reason) {
		Order order = orders.findById(orderId).orElseThrow(() -> ApiException.notFound("Order not found"));
		boolean owner = order.getUserId().equals(actor.getId());
		Organizer org = organizers.findByUserId(actor.getId()).orElse(null);
		Event event = events.findById(order.getEventId()).orElseThrow();
		boolean organiser = org != null && org.getId().equals(event.getOrganizerId());
		if (!owner && !organiser && !AccessPolicy.isAdmin(actor.getRole())) {
			throw ApiException.forbidden("You cannot refund this order");
		}
		if (!"paid".equals(order.getStatus())) {
			throw ApiException.bad("Only paid orders can be refunded");
		}
		if (!organiser && !AccessPolicy.isAdmin(actor.getRole())) {
			for (Ticket t : tickets.findByOrderId(order.getId())) {
				if (blocksBuyerRefund(order.getUserId(), t)) {
					throw ApiException.bad("A ticket on this order was sent, sold or already scanned, so we can't refund it here. Ask the organiser for help.");
				}
			}
		}
		Map<String, Object> quote = PhaseMath.cpaRefund(order.getTotal(), event.getStartDateTime(), OffsetDateTime.now());
		if ("too_late".equals(quote.get("band"))) {
			throw ApiException.bad("CPA: too late to refund after doors");
		}
		BigDecimal cash = (BigDecimal) quote.get("cash");
		BigDecimal credit = (BigDecimal) quote.get("credit");
		Refund r = new Refund();
		r.setOrderId(order.getId());
		r.setRequestedBy(actor.getId());
		r.setReason(reason + " [" + quote.get("band") + "]");
		r.setAmount(cash);
		r.setStatus("approved");
		r.setProcessedAt(OffsetDateTime.now());
		refunds.save(r);
		if (credit.signum() > 0) {
			auth.addWalletCredit(order.getUserId(), credit);
		}
		order.setStatus("refunded");
		orders.save(order);
		affiliateLedger.onRefund(order.getId());
		for (Ticket t : tickets.findByOrderId(order.getId())) {
			t.setStatus("refunded");
			tickets.save(t);
			types.lockById(t.getTicketTypeId()).ifPresent(tt -> {
				tt.setQuantitySold(Math.max(0, tt.getQuantitySold() - 1));
				tt.setQuantityAvailable(tt.getQuantityAvailable() + 1);
				types.save(tt);
			});
		}
		refreshSoldOut(order.getEventId());
		notifyWaitlist(order.getEventId());
		User buyer = auth.require(order.getUserId());
		notify.whatsapp(buyer, "refund_done",
				"CPA refund on " + event.getTitle() + ": cash R" + cash + ", Azantix credit R" + credit + ". QR is void.");
		Map<String, Object> out = new HashMap<>();
		out.put("refund", r.getId());
		out.put("status", "approved");
		out.put("cash", cash);
		out.put("credit", credit);
		out.put("band", quote.get("band"));
		out.put("providerRefund", paymentsGateway.providerRefund(order.getId(), cash, reason));
		return out;
	}

	private void schedulePayout(Event event, Order order) {
		BigDecimal net = order.getSubtotal();
		BigDecimal fast = Util.money(net.multiply(new BigDecimal("0.80")));
		BigDecimal reserve = Util.money(net.subtract(fast));
		Payout p = new Payout();
		p.setOrganizerId(event.getOrganizerId());
		p.setEventId(event.getId());
		p.setAmount(fast);
		p.setKind("sale");
		p.setStatus("pending");
		p.setScheduledFor(OffsetDateTime.now().plusHours(props.payout().rollingHours()));
		payouts.save(p);
		Payout hold = new Payout();
		hold.setOrganizerId(event.getOrganizerId());
		hold.setEventId(event.getId());
		hold.setAmount(reserve);
		hold.setKind("reserve");
		hold.setReservedAmount(reserve);
		hold.setReservedUntil(event.getEndDateTime().plusHours(48));
		hold.setStatus("pending");
		hold.setScheduledFor(event.getEndDateTime().plusHours(48));
		payouts.save(hold);
	}

	public Map<String, Object> orderView(Order order, User user) {
		return orderViews(List.of(order), user).get(0);
	}

	/**
	 * Views for a list of orders with 4 queries in total (events, items, ticket types, tickets), instead of
	 * 2 + items + tickets queries per order (N+1 on /orders/my).
	 */
	public List<Map<String, Object>> orderViews(List<Order> list, User user) {
		if (list.isEmpty()) return List.of();
		java.util.Set<UUID> orderIds = new java.util.LinkedHashSet<>();
		java.util.Set<UUID> eventIds = new java.util.LinkedHashSet<>();
		for (Order o : list) {
			orderIds.add(o.getId());
			eventIds.add(o.getEventId());
		}
		Map<UUID, Event> eventById = new HashMap<>();
		for (Event e : events.findAllById(eventIds)) eventById.put(e.getId(), e);
		Map<UUID, List<OrderItem>> itemsByOrder = new HashMap<>();
		Map<UUID, List<Ticket>> ticketsByOrder = new HashMap<>();
		java.util.Set<UUID> typeIds = new java.util.HashSet<>();
		for (OrderItem i : items.findByOrderIdIn(orderIds)) {
			itemsByOrder.computeIfAbsent(i.getOrderId(), k -> new ArrayList<>()).add(i);
			typeIds.add(i.getTicketTypeId());
		}
		for (Ticket t : tickets.findByOrderIdIn(orderIds)) {
			ticketsByOrder.computeIfAbsent(t.getOrderId(), k -> new ArrayList<>()).add(t);
			typeIds.add(t.getTicketTypeId());
		}
		Map<UUID, TicketType> typeById = loadTypes(typeIds);
		List<Map<String, Object>> out = new ArrayList<>(list.size());
		for (Order o : list) {
			out.add(buildOrderView(o, eventById, itemsByOrder.getOrDefault(o.getId(), List.of()),
					ticketsByOrder.getOrDefault(o.getId(), List.of()), typeById));
		}
		return out;
	}

	/**
	 * /tickets/my: the holder's tickets with their events and ticket types loaded in 2 queries, instead of 2 per ticket.
	 */
	@Transactional
	public List<Map<String, Object>> myTicketViews(List<Ticket> list, boolean rotating) {
		if (list.isEmpty()) return List.of();
		java.util.Set<UUID> eventIds = new java.util.HashSet<>();
		java.util.Set<UUID> typeIds = new java.util.HashSet<>();
		for (Ticket t : list) {
			eventIds.add(t.getEventId());
			typeIds.add(t.getTicketTypeId());
		}
		Map<UUID, Event> eventById = new HashMap<>();
		for (Event e : events.findAllById(eventIds)) eventById.put(e.getId(), e);
		Map<UUID, TicketType> typeById = loadTypes(typeIds);
		List<Map<String, Object>> out = new ArrayList<>(list.size());
		for (Ticket t : list) {
			Event e = java.util.Optional.ofNullable(eventById.get(t.getEventId())).orElseThrow();
			out.add(buildTicketView(t, e, false, rotating, typeById.get(t.getTicketTypeId())));
		}
		return out;
	}

	private Map<UUID, TicketType> loadTypes(java.util.Collection<UUID> ids) {
		Map<UUID, TicketType> typeById = new HashMap<>();
		if (!ids.isEmpty()) {
			for (TicketType tt : types.findAllById(ids)) typeById.put(tt.getId(), tt);
		}
		return typeById;
	}

	private Map<String, Object> buildOrderView(Order order, Map<UUID, Event> eventById, List<OrderItem> orderItems,
			List<Ticket> orderTickets, Map<UUID, TicketType> typeById) {
		Event event = java.util.Optional.ofNullable(eventById.get(order.getEventId())).orElseThrow();
		List<Map<String, Object>> lines = new ArrayList<>();
		for (OrderItem item : orderItems) {
			TicketType tt = java.util.Optional.ofNullable(typeById.get(item.getTicketTypeId())).orElseThrow();
			lines.add(Map.of("id", item.getId(), "name", tt.getName(), "quantity", item.getQuantity(),
					"unitPrice", item.getUnitPrice(), "totalPrice", item.getTotalPrice(), "ticketTypeId", tt.getId()));
		}
		List<Map<String, Object>> tix = new ArrayList<>();
		for (Ticket t : orderTickets) {
			tix.add(buildTicketView(t, event, false, false, typeById.get(t.getTicketTypeId())));
		}
		Map<String, Object> m = new HashMap<>();
		m.put("id", order.getId());
		m.put("status", order.getStatus());
		m.put("subtotal", order.getSubtotal());
		m.put("platformFee", order.getPlatformFee());
		m.put("discountAmount", order.getDiscountAmount() == null ? BigDecimal.ZERO : order.getDiscountAmount());
		m.put("saleSavings", order.getSaleSavings() == null ? BigDecimal.ZERO : order.getSaleSavings());
		m.put("discountSource", order.getDiscountSource() == null ? "" : order.getDiscountSource());
		m.put("creditApplied", order.getCreditApplied() == null ? BigDecimal.ZERO : order.getCreditApplied());
		m.put("rightsLevy", order.getRightsLevy() == null ? BigDecimal.ZERO : order.getRightsLevy());
		m.put("addonsTotal", order.getAddonsTotal() == null ? BigDecimal.ZERO : order.getAddonsTotal());
		m.put("currency", order.getCurrency() == null ? "ZAR" : order.getCurrency());
		m.put("cpaQuote", PhaseMath.cpaRefund(order.getTotal(), event.getStartDateTime(), OffsetDateTime.now()));
		m.put("total", order.getTotal());
		m.put("paymentMethod", order.getPaymentMethod());
		m.put("channel", order.getChannel() == null ? "online" : order.getChannel());
		m.put("doorTender", order.getDoorTender() == null ? "" : order.getDoorTender());
		m.put("buyerName", order.getBuyerName() == null ? "" : order.getBuyerName());
		m.put("holdExpiresAt", order.getHoldExpiresAt());
		m.put("createdAt", order.getCreatedAt());
		Map<String, Object> eventView = new HashMap<>();
		eventView.put("id", event.getId());
		eventView.put("title", event.getTitle());
		eventView.put("slug", event.getSlug());
		eventView.put("venueName", event.getVenueName() == null ? "" : event.getVenueName());
		eventView.put("startDateTime", event.getStartDateTime());
		eventView.put("bannerImageUrl", event.getBannerImageUrl() == null ? "" : event.getBannerImageUrl());
		eventView.put("country", event.getCountry() == null ? "ZA" : event.getCountry());
		eventView.put("currency", event.getCurrency() == null ? "ZAR" : event.getCurrency());
		eventView.put("activity", event.getActivity() == null ? "" : event.getActivity());
		eventView.put("campus", event.getCampus() == null ? "" : event.getCampus());
		m.put("event", eventView);
		m.put("free", OrderTotals.claim(order.getTotal()));
		boolean peachReady = (props.payments() != null && props.payments().peachLive()) || za.vula.api.payments.SimulatedPay.active(props);
		java.util.List<String> shown = PaymentRails.visible(PaymentRails.forCountry(event.getCountry()), peachReady,
				za.vula.api.payments.OzowPay.configured(), za.vula.api.payments.AltPay.cashConfigured(), za.vula.api.payments.AltPay.bnplConfigured(), order.getTotal());
		if (!"ZA".equalsIgnoreCase(event.getCountry() == null ? "ZA" : event.getCountry())) shown = PaymentRails.forCountry(event.getCountry());
		m.put("rails", shown);
		m.put("railDetails", PaymentRails.describe(shown));
		m.put("items", lines);
		m.put("tickets", tix);
		m.put("secondsLeft", Math.max(0, Duration.between(OffsetDateTime.now(), order.getHoldExpiresAt()).getSeconds()));
		return m;
	}

	public Map<String, Object> ticketView(Ticket t, Event event, boolean withQr) {
		return ticketView(t, event, withQr, false);
	}

	/**
	 * {@code rotating}: the holder's own app or web page asked for the rotating key (VULA3). The key is delivered even
	 * while the ticket is sealed so the phone can show the code offline at the door; the code only scans once unsealed.
	 * Delivering it switches the ticket to rotating-only, so earlier static codes and screenshots stop scanning.
	 */
	@Transactional
	public Map<String, Object> ticketView(Ticket t, Event event, boolean withQr, boolean rotating) {
		return buildTicketView(t, event, withQr, rotating, null);
	}

	/** {@code preloaded}: the ticket's type when the caller already batch-loaded it; null loads it here. */
	private Map<String, Object> buildTicketView(Ticket t, Event event, boolean withQr, boolean rotating, TicketType preloaded) {
		TicketType tt = preloaded != null ? preloaded : types.findById(t.getTicketTypeId()).orElseThrow();
		Map<String, Object> m = new HashMap<>();
		m.put("id", t.getId());
		m.put("bookingReference", t.getBookingReference());
		m.put("status", t.getStatus());
		m.put("ticketType", tt.getName());
		m.put("scanCount", t.getScanCount());
		m.put("faceValue", tt.getPrice());
		m.put("resaleCap", tt.getPrice().multiply(props.growth().resaleCap()));
		m.put("nfcUid", t.getNfcUid() == null ? "" : t.getNfcUid());
		m.put("seatLabel", t.getSeatLabel() == null ? "" : t.getSeatLabel());
		m.put("holderName", t.getHolderName() == null ? "" : t.getHolderName());
		OffsetDateTime unseals = SealRules.effective(t.getUnsealsAt(), event.getStartDateTime(), event.getSealHoursBefore());
		boolean show = SealRules.showCode(unseals, OffsetDateTime.now());
		m.put("sealed", !show);
		m.put("unsealsAt", unseals);
		m.put("event", Map.of("id", event.getId(), "title", event.getTitle(), "slug", event.getSlug(),
				"venueName", event.getVenueName(), "startDateTime", event.getStartDateTime(),
				"endDateTime", event.getEndDateTime(), "city", event.getCity(),
				"bannerImageUrl", event.getBannerImageUrl() == null ? "" : event.getBannerImageUrl()));
		if (rotating && "valid".equals(t.getStatus())) {
			if (!t.isRotatingQr()) {
				t.setRotatingQr(true);
				tickets.save(t);
			}
			m.put("qrFormat", "VULA3");
			m.put("rotatingKey", za.vula.api.common.QrKeys.ticketKey(props.qr().hmacSecret(), t.getEventId().toString(),
					t.getId().toString(), t.getQrSeed()));
			m.put("rotateSeconds", za.vula.api.common.QrKeys.STEP_SECONDS);
			m.put("serverTime", java.time.Instant.now().toString());
		}
		if (withQr && show && "valid".equals(t.getStatus()) && !t.isRotatingQr()) {
			int window = Util.qrWindow(OffsetDateTime.now(), props.qr().windowHours());
			m.put("qrData", Util.qrPayload(t.getId().toString(), t.getEventId().toString(), t.getQrSeed(), window,
					props.qr().hmacSecret()));
			m.put("currentWindow", window);
			m.put("windowHours", props.qr().windowHours());
		}
		return m;
	}

	public Map<String, Object> qrFor(User user, UUID ticketId) {
		return qrFor(user, ticketId, false);
	}

	@Transactional
	public Map<String, Object> qrFor(User user, UUID ticketId, boolean rotating) {
		Ticket t = tickets.findById(ticketId).orElseThrow(() -> ApiException.notFound("Ticket not found"));
		if (!t.getUserId().equals(user.getId()) && !AccessPolicy.isAdmin(user.getRole()) && !user.getRole().equals("staff")
				&& !user.getRole().equals("scanner") && !user.getRole().equals("supervisor")) {
			throw ApiException.forbidden("Not your ticket");
		}
		Event e = events.findById(t.getEventId()).orElseThrow();
		// Only the holder gets the rotating key; staff and admins see the static code as before.
		return ticketView(t, e, true, rotating && t.getUserId().equals(user.getId()));
	}

	public Map<String, Object> groupView(GroupBooking g, User viewer) {
		if (viewer == null) {
			throw ApiException.forbidden("Sign in to see this split");
		}
		Event e = events.findById(g.getEventId()).orElseThrow(() -> ApiException.notFound("Event not found"));
		requireCampusAudience(viewer, e);
		TicketType tt = types.findById(g.getTicketTypeId()).orElseThrow();
		List<GroupMember> rows = members.findByGroupBookingId(g.getId());
		List<UUID> memberIds = new ArrayList<>();
		List<String> phones = new ArrayList<>();
		boolean open = false;
		for (GroupMember m : rows) {
			if (m.getUserId() != null) memberIds.add(m.getUserId());
			phones.add(m.getInvitedPhone());
			if (PhoneMask.openSeat(m.getInvitedPhone()) && za.vula.api.split.SplitDeadlineRules.canStillPay(g.getStatus(),
					m.getStatus(), g.getPaymentDeadline(), m.getCircleOfferUntil(), OffsetDateTime.now())) open = true;
		}
		boolean member = SplitAccess.canRead(viewer.getId(), g.getLeaderUserId(), memberIds, phones, viewer.getPhone());
		if (!member && !open) {
			throw ApiException.forbidden("Only the group can see this split");
		}
		boolean leader = viewer.getId().equals(g.getLeaderUserId());
		BigDecimal due = shareDue(e, tt);
		List<Map<String, Object>> ms = new ArrayList<>();
		String payable = "";
		if (member) {
			for (GroupMember m : rows) {
				boolean canPay = za.vula.api.split.SplitDeadlineRules.canStillPay(g.getStatus(), m.getStatus(),
						g.getPaymentDeadline(), m.getCircleOfferUntil(), OffsetDateTime.now())
						&& SplitAccess.canPay(viewer.getId(), g.getLeaderUserId(), m.getUserId(), m.getInvitedPhone(), viewer.getPhone());
				if (canPay && payable.isEmpty() && (leader || PhoneMask.openSeat(m.getInvitedPhone())
						|| viewer.getId().equals(m.getUserId()) || SplitAccess.samePhone(viewer.getPhone(), m.getInvitedPhone()))) {
					if (!leader || viewer.getId().equals(m.getUserId()) || PhoneMask.openSeat(m.getInvitedPhone())
							|| SplitAccess.samePhone(viewer.getPhone(), m.getInvitedPhone())) {
						payable = m.getId().toString();
					}
				}
				Map<String, Object> row = new HashMap<>();
				row.put("id", m.getId());
				row.put("phone", PhoneMask.show(m.getInvitedPhone(), leader));
				row.put("status", m.getStatus());
				row.put("share", due);
				row.put("canPay", canPay);
				row.put("circleUntil", m.getCircleOfferUntil());
				ms.add(row);
			}
		}
		String url = WebOrigin.join(props.publicWeb(), "/split/" + g.getId());
		Map<String, Object> view = new HashMap<>();
		view.put("id", g.getId());
		view.put("status", g.getStatus());
		view.put("totalTickets", g.getTotalTickets());
		view.put("deadline", g.getPaymentDeadline());
		view.put("phase", za.vula.api.split.SplitDeadlineRules.GROUP_OPEN.equals(g.getStatus())
				&& za.vula.api.split.SplitDeadlineRules.pastDeadline(g.getPaymentDeadline(), OffsetDateTime.now())
				? "settling" : g.getStatus());
		view.put("event", Map.of("id", e.getId(), "title", e.getTitle(), "slug", e.getSlug()));
		view.put("ticketType", Map.of("id", tt.getId(), "name", tt.getName(), "price", due, "face", tt.getPrice()));
		view.put("perPerson", due);
		view.put("members", ms);
		view.put("leader", leader);
		view.put("member", member);
		view.put("openSeat", open);
		view.put("shareUrl", url);
		view.put("payableMemberId", payable);
		return view;
	}

	public OrderRepo orders() { return orders; }
	public TicketRepo tickets() { return tickets; }
	public WaitlistRepo waitlist() { return waitlist; }
	public GroupBookingRepo groups() { return groups; }
	public GroupMemberRepo members() { return members; }
	public RefundRepo refunds() { return refunds; }

	private za.vula.api.resale.WaitlistService waitlistService;

	@org.springframework.beans.factory.annotation.Autowired
	void setWaitlistService(@org.springframework.context.annotation.Lazy za.vula.api.resale.WaitlistService w) {
		this.waitlistService = w;
	}
	public PaymentRepo payments() { return payments; }
	public PayoutRepo payouts() { return payouts; }

	private record Held(TicketType type, int qty, BigDecimal unit, BigDecimal line, int saleQty, BigDecimal fullUnit) {}
}

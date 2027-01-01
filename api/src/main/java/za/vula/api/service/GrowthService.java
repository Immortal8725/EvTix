package za.vula.api.service;

import za.vula.api.security.AccessPolicy;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.common.GrowthMath;
import za.vula.api.common.TransferRules;
import za.vula.api.common.Util;
import za.vula.api.common.WebOrigin;
import za.vula.api.organiser.ResaleCode;
import za.vula.api.organiser.SealRules;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.Event;
import za.vula.api.domain.Order;
import za.vula.api.domain.Organizer;
import za.vula.api.domain.OrganizerFollow;
import za.vula.api.domain.PromoCode;
import za.vula.api.domain.PromoRedemption;
import za.vula.api.domain.Referral;
import za.vula.api.domain.ResaleListing;
import za.vula.api.domain.RevokedQrSeed;
import za.vula.api.domain.Seat;
import za.vula.api.domain.Ticket;
import za.vula.api.domain.TicketTransfer;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.TrackingLink;
import za.vula.api.domain.User;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrderRepo;
import za.vula.api.repo.OrganizerFollowRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.PromoCodeRepo;
import za.vula.api.repo.PromoRedemptionRepo;
import za.vula.api.repo.ReferralRepo;
import za.vula.api.repo.ResaleListingRepo;
import za.vula.api.repo.RevokedQrRepo;
import za.vula.api.repo.SeatRepo;
import za.vula.api.repo.TicketRepo;
import za.vula.api.repo.TicketTransferRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.repo.TrackingLinkRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.payments.SandboxPay;
import za.vula.api.wallet.WalletSigner;

@Service
public class GrowthService {
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	private org.springframework.context.ApplicationEventPublisher springEvents;
	private static final DateTimeFormatter ICS = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss");
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	private za.vula.api.ratings.EventRatingService ratings;
	private final PromoCodeRepo promos;
	private final PromoRedemptionRepo redemptions;
	private final ReferralRepo referrals;
	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.affiliates.AffiliateLedger affiliateLedger;
	private final ResaleListingRepo listings;
	private final OrderRepo orders;
	private final TicketRepo tickets;
	private final TicketTypeRepo types;
	private final EventRepo events;
	private final UserRepo users;
	private final OrganizerRepo organizers;
	private final NotifyService notify;
	private final VulaProperties props;
	private final WalletSigner walletSigner;
	private final RevokedQrRepo revokedSeeds;
	private final SeatRepo seats;
	private final TicketTransferRepo transfers;
	private final TrackingLinkRepo trackingLinks;
	private final OrganizerFollowRepo follows;
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	private za.vula.api.repo.OrderItemRepo orderItems;

	public GrowthService(PromoCodeRepo promos, PromoRedemptionRepo redemptions, ReferralRepo referrals,
			ResaleListingRepo listings, OrderRepo orders, TicketRepo tickets, TicketTypeRepo types, EventRepo events,
			UserRepo users, OrganizerRepo organizers, NotifyService notify, VulaProperties props,
			WalletSigner walletSigner, RevokedQrRepo revokedSeeds, SeatRepo seats, TicketTransferRepo transfers,
			TrackingLinkRepo trackingLinks, OrganizerFollowRepo follows) {
		this.promos = promos;
		this.redemptions = redemptions;
		this.referrals = referrals;
		this.listings = listings;
		this.orders = orders;
		this.tickets = tickets;
		this.types = types;
		this.events = events;
		this.users = users;
		this.organizers = organizers;
		this.notify = notify;
		this.props = props;
		this.walletSigner = walletSigner;
		this.revokedSeeds = revokedSeeds;
		this.seats = seats;
		this.transfers = transfers;
		this.trackingLinks = trackingLinks;
		this.follows = follows;
	}

	public String ensureReferralCode(User user) {
		if (user.getReferralCode() != null && !user.getReferralCode().isBlank()) {
			return user.getReferralCode();
		}
		String code = GrowthMath.referralCode(user.getFirstName(), user.getPhone());
		int n = 0;
		while (users.existsByReferralCodeIgnoreCase(code)) {
			code = GrowthMath.referralCode(user.getFirstName(), user.getPhone()) + Util.randomHex(1).toUpperCase();
			if (++n > 8) {
				code = "VULA" + Util.randomHex(3).toUpperCase();
				break;
			}
		}
		user.setReferralCode(code);
		if (user.getReferralCredit() == null) {
			user.setReferralCredit(BigDecimal.ZERO);
		}
		users.save(user);
		return code;
	}

	public void attachReferrer(User user, String rawCode) {
		if (rawCode == null || rawCode.isBlank() || user.getReferredBy() != null) {
			return;
		}
		users.findByReferralCodeIgnoreCase(rawCode.trim()).ifPresent(ref -> {
			if (!ref.getId().equals(user.getId())) {
				user.setReferredBy(ref.getId());
				users.save(user);
			}
		});
	}

	@Transactional
	public PromoCode createPromo(User actor, Map<String, Object> body) {
		var org = organizers.findByUserId(actor.getId()).orElseThrow(() -> ApiException.forbidden("Organiser only"));
		String code = String.valueOf(body.get("code")).trim().toUpperCase();
		if (code.length() < 3) {
			throw ApiException.bad("Code must be at least 3 characters");
		}
		promos.findByCodeIgnoreCase(code).ifPresent(p -> {
			throw ApiException.conflict("That code is already in use");
		});
		PromoCode p = new PromoCode();
		p.setOrganizerId(org.getId());
		if (body.get("eventId") != null && !body.get("eventId").toString().isBlank()) {
			UUID eventId = UUID.fromString(body.get("eventId").toString());
			Event e = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
			if (!e.getOrganizerId().equals(org.getId())) {
				throw ApiException.forbidden("Not your event");
			}
			p.setEventId(eventId);
		}
		p.setCode(code);
		String type = body.getOrDefault("discountType", "percent").toString();
		if (!"percent".equals(type) && !"fixed".equals(type)) {
			throw ApiException.bad("discountType must be percent or fixed");
		}
		p.setDiscountType(type);
		p.setValue(new BigDecimal(body.get("value").toString()));
		if ("percent".equals(type) && p.getValue().compareTo(new BigDecimal("50")) > 0) {
			throw ApiException.bad("Percent codes cap at 50%");
		}
		p.setMaxRedemptions(body.get("maxRedemptions") == null ? null : Integer.parseInt(body.get("maxRedemptions").toString()));
		p.setMinSubtotal(body.get("minSubtotal") == null ? BigDecimal.ZERO : new BigDecimal(body.get("minSubtotal").toString()));
		p.setActive(true);
		return promos.save(p);
	}

	public List<Map<String, Object>> organizerPromos(User actor) {
		var org = organizers.findByUserId(actor.getId()).orElseThrow(() -> ApiException.forbidden("Organiser only"));
		return promos.findByOrganizerIdOrderByCreatedAtDesc(org.getId()).stream().map(this::promoView).toList();
	}

	/** Pause or resume a promo code. Only the organiser who owns it. */
	@org.springframework.transaction.annotation.Transactional
	public Map<String, Object> setPromoActive(User actor, UUID promoId, boolean active) {
		var org = organizers.findByUserId(actor.getId()).orElseThrow(() -> ApiException.forbidden("Organiser only"));
		PromoCode p = promos.findById(promoId).orElseThrow(() -> ApiException.notFound("Promo code not found"));
		if (!org.getId().equals(p.getOrganizerId())) {
			throw ApiException.forbidden("Not your promo code");
		}
		p.setActive(active);
		promos.save(p);
		return promoView(p);
	}

	public Map<String, Object> previewPromo(String code, UUID eventId, BigDecimal subtotal) {
		PromoCode p = loadPromo(code, eventId, subtotal);
		BigDecimal off = GrowthMath.discount(p.getDiscountType(), p.getValue(), subtotal);
		Map<String, Object> m = promoView(p);
		m.put("discount", off);
		m.put("newSubtotal", Util.money(subtotal.subtract(off)));
		return m;
	}

	@Transactional
	public Map<String, Object> applyPromo(User user, UUID orderId, String code) {
		Order order = orders.findById(orderId).orElseThrow(() -> ApiException.notFound("Order not found"));
		if (!order.getUserId().equals(user.getId())) {
			throw ApiException.forbidden("Not your order");
		}
		if (!"held".equals(order.getStatus()) && !"payment_pending".equals(order.getStatus())) {
			throw ApiException.bad("Promo can only be applied before payment");
		}
		BigDecimal saleSavings = nz(order.getSaleSavings());
		boolean saleInPrice = saleSavings.signum() > 0 && !"promo".equals(order.getDiscountSource());
		// A promo is worked out on the full price; the bigger of the promo and the sale wins.
		BigDecimal fullSubtotal = saleInPrice ? order.getSubtotal().add(saleSavings) : order.getSubtotal();
		PromoCode p = loadPromo(code, order.getEventId(), fullSubtotal);
		if (redemptions.existsByPromoIdAndUserId(p.getId(), user.getId())) {
			throw ApiException.conflict("You already used this code");
		}
		BigDecimal off = GrowthMath.discount(p.getDiscountType(), p.getValue(), fullSubtotal);
		if (saleSavings.signum() > 0 && !SaleRules.promoWins(saleSavings, off)) {
			Map<String, Object> kept = new HashMap<>();
			kept.put("applied", false);
			kept.put("kept", "sale");
			kept.put("code", p.getCode());
			kept.put("discount", off);
			kept.put("saleSavings", saleSavings);
			kept.put("total", order.getTotal());
			kept.put("subtotal", order.getSubtotal());
			kept.put("platformFee", order.getPlatformFee());
			kept.put("creditApplied", nz(order.getCreditApplied()));
			kept.put("message", "The sale already saves you R" + saleSavings.toPlainString() + ", more than " + p.getCode()
					+ " (R" + off.toPlainString() + "). You keep the sale price. The bigger discount wins.");
			return kept;
		}
		if (saleInPrice) {
			restoreFullPrices(order);
			order.setSubtotal(Util.money(fullSubtotal));
		}
		order.setPromoCodeId(p.getId());
		order.setDiscountAmount(off);
		order.setDiscountSource("promo");
		reprice(order);
		orders.save(order);
		Map<String, Object> m = new HashMap<>();
		m.put("applied", true);
		m.put("kept", "promo");
		m.put("discount", off);
		m.put("saleSavings", saleSavings);
		m.put("total", order.getTotal());
		m.put("subtotal", order.getSubtotal());
		m.put("platformFee", order.getPlatformFee());
		m.put("creditApplied", nz(order.getCreditApplied()));
		m.put("code", p.getCode());
		if (saleSavings.signum() > 0) {
			m.put("message", p.getCode() + " saves you R" + off.toPlainString() + ", more than the sale (R" + saleSavings.toPlainString()
					+ "), so it replaces the sale price. The bigger discount wins.");
		}
		return m;
	}

	@Transactional
	public Map<String, Object> applyCredit(User user, UUID orderId) {
		Order order = orders.findById(orderId).orElseThrow(() -> ApiException.notFound("Order not found"));
		if (!order.getUserId().equals(user.getId())) {
			throw ApiException.forbidden("Not your order");
		}
		BigDecimal wallet = nz(user.getReferralCredit());
		if (wallet.signum() <= 0) {
			throw ApiException.bad("No referral credit to apply");
		}
		BigDecimal afterDiscount = order.getSubtotal().subtract(nz(order.getDiscountAmount())).add(order.getPlatformFee());
		BigDecimal use = wallet.min(afterDiscount);
		order.setCreditApplied(use);
		reprice(order);
		orders.save(order);
		return Map.of("creditApplied", use, "total", order.getTotal(), "walletLeft", Util.money(wallet.subtract(use)));
	}

	@Transactional
	public Map<String, Object> attachReferral(User user, UUID orderId, String code) {
		Order order = orders.findById(orderId).orElseThrow(() -> ApiException.notFound("Order not found"));
		if (!order.getUserId().equals(user.getId())) {
			throw ApiException.forbidden("Not your order");
		}
		User referrer = users.findByReferralCodeIgnoreCase(code.trim())
				.orElseThrow(() -> ApiException.notFound("Unknown referral code"));
		if (referrer.getId().equals(user.getId())) {
			throw ApiException.bad("You cannot refer yourself");
		}
		order.setReferralCode(referrer.getReferralCode());
		orders.save(order);
		attachReferrer(user, code);
		return Map.of("referralCode", referrer.getReferralCode());
	}

	@Transactional
	public void onOrderPaid(Order order, User buyer) {
		if (order.getPromoCodeId() != null) {
			promos.findById(order.getPromoCodeId()).ifPresent(p -> {
				p.setRedemptionCount(p.getRedemptionCount() + 1);
				promos.save(p);
				PromoRedemption r = new PromoRedemption();
				r.setPromoId(p.getId());
				r.setUserId(buyer.getId());
				r.setOrderId(order.getId());
				r.setAmount(nz(order.getDiscountAmount()));
				redemptions.save(r);
			});
		}
		if (nz(order.getCreditApplied()).signum() > 0) {
			buyer.setReferralCredit(nz(buyer.getReferralCredit()).subtract(order.getCreditApplied()).max(BigDecimal.ZERO));
			users.save(buyer);
		}
		UUID referrerId = buyer.getReferredBy();
		if (referrerId == null && order.getReferralCode() != null) {
			referrerId = users.findByReferralCodeIgnoreCase(order.getReferralCode()).map(User::getId).orElse(null);
		}
		if (order.getTrackingCode() != null && !order.getTrackingCode().isBlank()) {
			trackingLinks.findByEventIdAndCodeIgnoreCase(order.getEventId(), order.getTrackingCode().trim()).ifPresent(link -> {
				link.setSalesCount(link.getSalesCount() + 1);
				trackingLinks.save(link);
			});
		}
		// An active affiliate earns a share of the booking fee on every order through their link, instead of the
		// one-off buyer referral credit.
		if (affiliateLedger.onOrderPaid(order, buyer.getId(), referrerId)) {
			return;
		}
		if (referrerId != null && !referrals.existsByRefereeIdAndStatus(buyer.getId(), "credited")) {
			User referrer = users.findById(referrerId).orElse(null);
			if (referrer != null && !referrer.getId().equals(buyer.getId())) {
				BigDecimal credit = props.growth().referralCredit();
				referrer.setReferralCredit(nz(referrer.getReferralCredit()).add(credit));
				users.save(referrer);
				Referral ref = new Referral();
				ref.setReferrerId(referrer.getId());
				ref.setRefereeId(buyer.getId());
				ref.setOrderId(order.getId());
				ref.setCreditAmount(credit);
				ref.setStatus("credited");
				referrals.save(ref);
				notify.whatsapp(referrer, "referral_credit",
						"R" + credit + " referral credit landed. A friend bought tickets with your code "
								+ ensureReferralCode(referrer) + ".");
			}
		}
	}

	public Map<String, Object> myInvite(User user) {
		ensureReferralCode(user);
		List<Map<String, Object>> history = new ArrayList<>();
		for (Referral r : referrals.findByReferrerIdOrderByCreatedAtDesc(user.getId())) {
			history.add(Map.of(
					"id", r.getId(),
					"amount", r.getCreditAmount(),
					"status", r.getStatus(),
					"at", r.getCreatedAt()));
		}
		return Map.of(
				"code", user.getReferralCode(),
				"credit", nz(user.getReferralCredit()),
				"referrals", history);
	}

	@Transactional
	public Map<String, Object> listTicket(User seller, UUID ticketId, BigDecimal asking) {
		Ticket t = tickets.findById(ticketId).orElseThrow(() -> ApiException.notFound("Ticket not found"));
		if (!t.getUserId().equals(seller.getId())) {
			throw ApiException.forbidden("Not your ticket");
		}
		if (!"valid".equals(t.getStatus())) {
			throw ApiException.bad("Only unused tickets can be resold");
		}
		Event event = events.findById(t.getEventId()).orElseThrow();
		if (!event.getStartDateTime().isAfter(OffsetDateTime.now().plusHours(2))) {
			throw ApiException.bad("Resale closes 2 hours before doors");
		}
		listings.findByTicketIdAndStatus(ticketId, "listed").ifPresent(l -> {
			throw ApiException.conflict("Already listed");
		});
		TicketType tt = types.findById(t.getTicketTypeId()).orElseThrow();
		BigDecimal cap = za.vula.api.resale.FairResale.cap(tt.getPrice(), event.getResaleMaxMarkupPct());
		if (asking.compareTo(cap) > 0) {
			throw ApiException.bad(za.vula.api.resale.FairResale.capMessage(cap, event.getResaleMaxMarkupPct()));
		}
		if (asking.signum() <= 0) {
			throw ApiException.bad("Asking price must be positive");
		}
		t.setStatus("listed");
		tickets.save(t);
		ResaleListing listing = new ResaleListing();
		listing.setTicketId(t.getId());
		listing.setSellerId(seller.getId());
		listing.setEventId(event.getId());
		listing.setTicketTypeId(tt.getId());
		listing.setFaceValue(tt.getPrice());
		listing.setAskingPrice(Util.money(asking));
		listing.setStatus("listed");
		listing = listings.save(listing);
		if (waitlistService != null) waitlistService.offerResale(listing);
		return listingView(listing, event, tt);
	}

	@Transactional
	public Map<String, Object> cancelListing(User seller, UUID listingId) {
		ResaleListing listing = listings.findById(listingId).orElseThrow(() -> ApiException.notFound("Listing not found"));
		if (!listing.getSellerId().equals(seller.getId())) {
			throw ApiException.forbidden("Not your listing");
		}
		if (!"listed".equals(listing.getStatus())) {
			throw ApiException.bad("Listing is not active");
		}
		listing.setStatus("cancelled");
		listings.save(listing);
		tickets.findById(listing.getTicketId()).ifPresent(t -> {
			t.setStatus("valid");
			tickets.save(t);
		});
		return Map.of("status", "cancelled", "id", listing.getId());
	}

	public List<Map<String, Object>> marketplace(String city) {
		List<Map<String, Object>> out = new ArrayList<>();
		for (ResaleListing listing : listings.findByStatusOrderByCreatedAtDesc("listed")) {
			Event event = events.findById(listing.getEventId()).orElse(null);
			if (event == null) continue;
			if (city != null && !city.isBlank() && !event.getCity().equalsIgnoreCase(city)) continue;
			TicketType tt = types.findById(listing.getTicketTypeId()).orElseThrow();
			out.add(listingView(listing, event, tt));
		}
		return out;
	}

	public Map<String, Object> getListing(UUID id) {
		ResaleListing listing = listings.findById(id).orElseThrow(() -> ApiException.notFound("Listing not found"));
		Event event = events.findById(listing.getEventId()).orElseThrow();
		TicketType tt = types.findById(listing.getTicketTypeId()).orElseThrow();
		return listingView(listing, event, tt);
	}

	public ResaleListing requireListed(UUID listingId) {
		return requireListed(listingId, null);
	}

	/** {@code buyer} may be null for a read; a buyer is refused while the ticket is held for the next person on the waiting list. */
	public ResaleListing requireListed(UUID listingId, User buyer) {
		ResaleListing listing = listings.findById(listingId).orElseThrow(() -> ApiException.notFound("Listing not found"));
		if (!"listed".equals(listing.getStatus())) {
			throw ApiException.conflict("This listing is not available");
		}
		BigDecimal markup = events.findById(listing.getEventId()).map(Event::getResaleMaxMarkupPct).orElse(BigDecimal.ZERO);
		BigDecimal cap = za.vula.api.resale.FairResale.cap(listing.getFaceValue(), markup);
		// Listings made before face-value resale keep the old platform ceiling.
		BigDecimal legacy = GrowthMath.maxAsk(listing.getFaceValue(), props.growth().resaleCap());
		if (listing.getAskingPrice().compareTo(cap.max(legacy)) > 0) {
			throw ApiException.bad(za.vula.api.resale.FairResale.capMessage(cap, markup));
		}
		if (buyer != null && za.vula.api.resale.FairResale.firstDibsBlocks(listing.getReservedFor(), listing.getReservedUntil(),
				buyer.getId(), OffsetDateTime.now())) {
			throw ApiException.conflict("Held for the next person on the waiting list until "
					+ listing.getReservedUntil().atZoneSameInstant(java.time.ZoneId.of("Africa/Johannesburg")).toLocalTime().withNano(0)
					+ ". Check back after that.");
		}
		return listing;
	}

	public List<Map<String, Object>> eventResale(UUID eventId) {
		Event event = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		List<Map<String, Object>> out = new java.util.ArrayList<>();
		for (ResaleListing l : listings.findByEventIdAndStatus(eventId, "listed")) {
			TicketType tt = types.findById(l.getTicketTypeId()).orElseThrow();
			Map<String, Object> v = new java.util.HashMap<>(listingView(l, event, tt));
			v.put("heldForWaitlist", za.vula.api.resale.FairResale.firstDibsBlocks(l.getReservedFor(), l.getReservedUntil(), null,
					OffsetDateTime.now()));
			out.add(v);
		}
		return out;
	}

	@Transactional
	public Map<String, Object> setResalePolicy(User user, UUID eventId, BigDecimal pct) {
		Event e = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		Organizer org = organizers.findByUserId(user.getId()).orElse(null);
		if (!AccessPolicy.isAdmin(user.getRole()) && (org == null || !org.getId().equals(e.getOrganizerId()))) {
			throw ApiException.forbidden("Not your event");
		}
		e.setResaleMaxMarkupPct(za.vula.api.resale.FairResale.checkMarkup(pct));
		events.save(e);
		return Map.of("resaleMaxMarkupPct", e.getResaleMaxMarkupPct(), "example",
				za.vula.api.resale.FairResale.capMessage(za.vula.api.resale.FairResale.cap(new BigDecimal("100.00"), e.getResaleMaxMarkupPct()),
						e.getResaleMaxMarkupPct()) + " on a R100 ticket");
	}

	private za.vula.api.resale.WaitlistService waitlistService;

	@org.springframework.beans.factory.annotation.Autowired
	void setWaitlistService(@org.springframework.context.annotation.Lazy za.vula.api.resale.WaitlistService w) {
		this.waitlistService = w;
	}

	@Transactional
	public Order reserveResale(User buyer, UUID listingId) {
		ResaleListing listing = requireListed(listingId, buyer);
		if (listing.getSellerId().equals(buyer.getId())) {
			throw ApiException.bad("You cannot buy your own listing");
		}
		Event event = events.findById(listing.getEventId()).orElseThrow();
		listing.setStatus("pending");
		listing.setBuyerId(buyer.getId());
		listings.save(listing);
		Order order = new Order();
		order.setUserId(buyer.getId());
		order.setEventId(event.getId());
		order.setStatus("payment_pending");
		order.setChannel("resale");
		order.setResaleListingId(listing.getId());
		order.setSubtotal(listing.getAskingPrice());
		order.setPlatformFee(BigDecimal.ZERO);
		order.setRightsLevy(BigDecimal.ZERO);
		order.setAddonsTotal(BigDecimal.ZERO);
		order.setDiscountAmount(BigDecimal.ZERO);
		order.setCreditApplied(BigDecimal.ZERO);
		order.setCurrency(event.getCurrency() == null ? "ZAR" : event.getCurrency());
		order.setTotal(listing.getAskingPrice());
		order.setHoldExpiresAt(OffsetDateTime.now().plusSeconds(props.platform().holdSeconds()));
		Order saved = orders.save(order);
		if (springEvents != null) {
			springEvents.publishEvent(new za.vula.api.checkout.CheckoutFunnelEvents.Started(saved.getId()));
		}
		return saved;
	}

	public Map<String, Object> buyListing(User buyer, UUID listingId) {
		throw SandboxPay.refused();
	}

	@Transactional
	public Map<String, Object> completeResale(UUID listingId, boolean success) {
		ResaleListing listing = listings.findById(listingId).orElseThrow(() -> ApiException.notFound("Listing not found"));
		if (!success) {
			listing.setStatus("listed");
			listing.setBuyerId(null);
			listings.save(listing);
			return Map.of("status", "listed", "reason", "Payment failed");
		}
		if ("sold".equals(listing.getStatus())) {
			return listingView(listing, events.findById(listing.getEventId()).orElseThrow(),
					types.findById(listing.getTicketTypeId()).orElseThrow());
		}
		if (listing.getBuyerId() == null) {
			throw ApiException.bad("No buyer on this listing");
		}
		Ticket old = tickets.findById(listing.getTicketId()).orElseThrow();
		Ticket fresh = reissueTo(old, listing.getBuyerId(), "resale");
		listing.setStatus("sold");
		listing.setSoldAt(OffsetDateTime.now());
		listing.setNewTicketId(fresh.getId());
		listings.save(listing);
		User buyer = users.findById(listing.getBuyerId()).orElseThrow();
		User seller = users.findById(listing.getSellerId()).orElseThrow();
		Event event = events.findById(listing.getEventId()).orElseThrow();
		notify.whatsapp(buyer, "resale_bought",
				"You’re in. " + event.getTitle() + " ticket transferred. New QR: " + fresh.getBookingReference()
						+ ". The old code is dead.");
		notify.whatsapp(seller, "resale_sold",
				"Your " + event.getTitle() + " ticket sold for R" + listing.getAskingPrice()
						+ ". Payout after the 24h rolling reserve.");
		return listingView(listing, event, types.findById(listing.getTicketTypeId()).orElseThrow());
	}

	private Ticket reissueTo(Ticket old, UUID newOwnerId, String reason) {
		String retired = old.getQrSeed();
		String live = Util.randomHex(16);
		while (live.equals(retired)) {
			live = Util.randomHex(16);
		}
		ResaleCode.Pass pass = ResaleCode.reissue(retired, live);
		RevokedQrSeed revoked = new RevokedQrSeed();
		revoked.setTicketId(old.getId());
		revoked.setQrSeed(pass.retiredSeed());
		revoked.setReason(reason);
		revokedSeeds.save(revoked);
		old.setStatus("transferred");
		old.setQrSeed(pass.liveSeed());
		tickets.save(old);
		Ticket fresh = new Ticket();
		fresh.setOrderId(old.getOrderId());
		fresh.setOrderItemId(old.getOrderItemId());
		fresh.setTicketTypeId(old.getTicketTypeId());
		fresh.setEventId(old.getEventId());
		fresh.setUserId(newOwnerId);
		fresh.setBookingReference(Util.bookingRef());
		fresh.setStatus("valid");
		fresh.setQrSeed(Util.randomHex(16));
		fresh.setTransferredFrom(old.getId());
		fresh.setUnsealsAt(old.getUnsealsAt());
		fresh.setHolderName(old.getHolderName());
		fresh.setNfcUid(za.vula.api.common.PhaseMath.nfcUid(fresh.getBookingReference()));
		if (old.getSeatId() != null) {
			fresh.setSeatId(old.getSeatId());
			fresh.setSeatLabel(old.getSeatLabel());
		}
		fresh = tickets.save(fresh);
		if (old.getSeatId() != null) {
			Ticket issued = fresh;
			seats.findById(old.getSeatId()).ifPresent(seat -> {
				seat.setTicketId(issued.getId());
				seat.setStatus("sold");
				seats.save(seat);
			});
		}
		return fresh;
	}

	@Transactional
	public Map<String, Object> openTransfer(User owner, UUID ticketId) {
		Ticket ticket = tickets.findById(ticketId).orElseThrow(() -> ApiException.notFound("Ticket not found"));
		if (!ticket.getUserId().equals(owner.getId())) {
			throw ApiException.forbidden("Not your ticket");
		}
		if (!"valid".equals(ticket.getStatus())) {
			throw ApiException.bad("Only a valid ticket can be sent");
		}
		listings.findByTicketIdAndStatus(ticketId, "listed").ifPresent(l -> {
			throw ApiException.conflict("Cancel the resale listing before sending this ticket");
		});
		transfers.findByTicketIdAndStatus(ticketId, "open").ifPresent(open -> {
			throw ApiException.conflict("A claim link is already open");
		});
		TicketType tt = types.findById(ticket.getTicketTypeId()).orElseThrow();
		TransferRules.assertWithinCap(java.math.BigDecimal.ZERO, GrowthMath.maxAsk(tt.getPrice(), props.growth().resaleCap()));
		Event event = events.findById(ticket.getEventId()).orElseThrow();
		TicketTransfer transfer = new TicketTransfer();
		transfer.setTicketId(ticket.getId());
		transfer.setFromUserId(owner.getId());
		transfer.setToken(Util.randomHex(16));
		transfer.setStatus("open");
		transfer = transfers.save(transfer);
		String url = WebOrigin.join(props.publicWeb(), "/claim/" + transfer.getToken());
		return Map.of("token", transfer.getToken(), "url", url, "status", "open",
				"event", event.getTitle(), "price", java.math.BigDecimal.ZERO);
	}

	/**
	 * Named transfer to a phone number that already has an Azantix account. The ticket is reissued to that person
	 * with a new seed, so the sender's QR (static or rotating, online or on an offline gate after its next sync) dies.
	 */
	@Transactional
	public Map<String, Object> sendToPhone(User owner, UUID ticketId, String rawPhone, String holderName) {
		Ticket ticket = tickets.findById(ticketId).orElseThrow(() -> ApiException.notFound("Ticket not found"));
		if (!ticket.getUserId().equals(owner.getId())) {
			throw ApiException.forbidden("Not your ticket");
		}
		if (!"valid".equals(ticket.getStatus()) || ticket.getScanCount() > 0) {
			throw ApiException.bad("Only an unused, valid ticket can be sent");
		}
		String phone;
		try {
			phone = Util.normalizePhone(rawPhone);
		} catch (RuntimeException e) {
			throw ApiException.bad("Enter a valid SA cellphone number");
		}
		if (phone == null || !phone.matches("0[6-8]\\d{8}")) {
			throw ApiException.bad("Enter a valid SA cellphone number");
		}
		User to = users.findByPhone(phone).orElseThrow(() -> ApiException.notFound(
				"No Azantix account on that number yet. Ask them to sign up, or send a claim link instead."));
		if (to.getId().equals(owner.getId())) {
			throw ApiException.bad("That is your own number");
		}
		listings.findByTicketIdAndStatus(ticketId, "listed").ifPresent(l -> {
			throw ApiException.conflict("Cancel the resale listing before sending this ticket");
		});
		transfers.findByTicketIdAndStatus(ticketId, "open").ifPresent(open -> {
			open.setStatus("cancelled");
			transfers.save(open);
		});
		Ticket fresh = reissueTo(ticket, to.getId(), "named_transfer");
		String name = holderName == null || holderName.isBlank()
				? ((to.getFirstName() == null ? "" : to.getFirstName()) + " " + (to.getLastName() == null ? "" : to.getLastName())).trim()
				: holderName.trim();
		if (!name.isEmpty()) {
			fresh.setHolderName(name.length() > 120 ? name.substring(0, 120) : name);
			tickets.save(fresh);
		}
		TicketTransfer record = new TicketTransfer();
		record.setTicketId(ticket.getId());
		record.setFromUserId(owner.getId());
		record.setToken(Util.randomHex(16));
		record.setStatus("claimed");
		record.setClaimedBy(to.getId());
		record.setClaimedAt(OffsetDateTime.now());
		record.setToPhone(phone);
		transfers.save(record);
		Event event = events.findById(ticket.getEventId()).orElseThrow();
		note(owner, "ticket_sent", "You sent your " + event.getTitle() + " ticket to " + Util.maskPhone(phone) + ". Your old QR no longer works.");
		note(to, "ticket_received", "A " + event.getTitle() + " ticket was sent to you. Ref: " + fresh.getBookingReference() + ".");
		return Map.of("status", "sent", "ticketId", fresh.getId(), "to", Util.maskPhone(phone),
				"holderName", fresh.getHolderName() == null ? "" : fresh.getHolderName());
	}

	public Map<String, Object> previewTransfer(String token) {
		TicketTransfer transfer = transfers.findByToken(token).orElseThrow(() -> ApiException.notFound("Claim link not found"));
		Ticket ticket = tickets.findById(transfer.getTicketId()).orElseThrow();
		Event event = events.findById(ticket.getEventId()).orElseThrow();
		return Map.of(
				"status", transfer.getStatus(),
				"claimable", TransferRules.claimable(transfer.getStatus()) && "valid".equals(ticket.getStatus()),
				"event", Map.of("title", event.getTitle(), "slug", event.getSlug(),
						"startDateTime", event.getStartDateTime(), "venueName", event.getVenueName() == null ? "" : event.getVenueName()));
	}

	@Transactional
	public Map<String, Object> claimTransfer(User claimer, String token) {
		TicketTransfer transfer = transfers.findByToken(token).orElseThrow(() -> ApiException.notFound("Claim link not found"));
		if (!TransferRules.claimable(transfer.getStatus())) {
			throw ApiException.conflict("This link was already used");
		}
		if (transfer.getFromUserId().equals(claimer.getId())) {
			throw ApiException.bad("You cannot claim your own ticket");
		}
		Ticket old = tickets.findById(transfer.getTicketId()).orElseThrow();
		if (!"valid".equals(old.getStatus()) || !old.getUserId().equals(transfer.getFromUserId())) {
			throw ApiException.bad("This ticket can no longer be claimed");
		}
		TicketType tt = types.findById(old.getTicketTypeId()).orElseThrow();
		TransferRules.assertWithinCap(java.math.BigDecimal.ZERO, GrowthMath.maxAsk(tt.getPrice(), props.growth().resaleCap()));
		Ticket fresh = reissueTo(old, claimer.getId(), "transfer");
		transfer.setStatus("claimed");
		transfer.setClaimedBy(claimer.getId());
		transfer.setClaimedAt(OffsetDateTime.now());
		transfers.save(transfer);
		Event event = events.findById(old.getEventId()).orElseThrow();
		users.findById(transfer.getFromUserId()).ifPresent(sender -> note(sender, "ticket_sent",
				"Your " + event.getTitle() + " ticket was claimed. The old QR is dead."));
		note(claimer, "ticket_received",
				"You’re in. " + event.getTitle() + " is yours. New ref: " + fresh.getBookingReference() + ". The old code is dead.");
		return Map.of("status", "claimed", "ticketId", fresh.getId(), "bookingReference", fresh.getBookingReference());
	}

	@Transactional
	public Map<String, Object> createTrackingLink(User user, UUID eventId, String label) {
		Organizer org = organizers.findByUserId(user.getId()).orElse(null);
		Event event = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		if (!AccessPolicy.isAdmin(user.getRole()) && (org == null || !org.getId().equals(event.getOrganizerId()))) {
			throw ApiException.forbidden("Not your event");
		}
		if (label == null || label.isBlank()) {
			throw ApiException.bad("Name this link");
		}
		TrackingLink link = new TrackingLink();
		link.setOrganizerId(event.getOrganizerId());
		link.setEventId(event.getId());
		link.setLabel(label.trim());
		link.setCode("t" + Util.randomHex(3));
		link = trackingLinks.save(link);
		String url = WebOrigin.join(props.publicWeb(), "/events/" + event.getSlug() + "?src=" + link.getCode());
		return Map.of("id", link.getId(), "code", link.getCode(), "label", link.getLabel(), "salesCount", 0, "url", url);
	}

	public List<Map<String, Object>> listTrackingLinks(User user, UUID eventId) {
		Organizer org = organizers.findByUserId(user.getId()).orElse(null);
		Event event = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		if (!AccessPolicy.isAdmin(user.getRole()) && (org == null || !org.getId().equals(event.getOrganizerId()))) {
			throw ApiException.forbidden("Not your event");
		}
		String origin = WebOrigin.join(props.publicWeb(), "/events/" + event.getSlug());
		List<Map<String, Object>> out = new ArrayList<>();
		for (TrackingLink link : trackingLinks.findByEventIdOrderByCreatedAtDesc(eventId)) {
			out.add(Map.of("id", link.getId(), "code", link.getCode(), "label", link.getLabel(),
					"salesCount", link.getSalesCount(), "url", origin + "?src=" + link.getCode()));
		}
		return out;
	}

	@Transactional
	public Map<String, Object> follow(User user, UUID organizerId, boolean want) {
		Organizer org = organizers.findById(organizerId).orElseThrow(() -> ApiException.notFound("Organiser not found"));
		if (!org.isApproved() && !AccessPolicy.isAdmin(user.getRole())) {
			throw ApiException.bad("That organiser is not public yet");
		}
		var existing = follows.findByUserIdAndOrganizerId(user.getId(), org.getId());
		if (want && existing.isEmpty()) {
			OrganizerFollow row = new OrganizerFollow();
			row.setUserId(user.getId());
			row.setOrganizerId(org.getId());
			follows.save(row);
		} else if (!want && existing.isPresent()) {
			follows.delete(existing.get());
		}
		return Map.of("following", want, "followerCount", follows.countByOrganizerId(org.getId()), "slug", organiserSlug(org));
	}

	public Map<String, Object> organiserProfile(String slug, UUID viewerId) {
		Organizer org = organizers.findBySlug(slug).orElseThrow(() -> ApiException.notFound("Organiser not found"));
		if (!org.isApproved()) {
			throw ApiException.notFound("Organiser not found");
		}
		List<Map<String, Object>> upcoming = new ArrayList<>();
		for (Event event : events.findByOrganizerIdOrderByStartDateTimeDesc(org.getId())) {
			if (!"published".equals(event.getStatus())) continue;
			upcoming.add(Map.of("id", event.getId(), "slug", event.getSlug(), "title", event.getTitle(),
					"city", event.getCity() == null ? "" : event.getCity(),
					"startDateTime", event.getStartDateTime()));
		}
		Map<String, Object> view = new HashMap<>();
		view.put("id", org.getId());
		view.put("slug", organiserSlug(org));
		view.put("businessName", org.getBusinessName());
		view.put("followerCount", follows.countByOrganizerId(org.getId()));
		view.put("events", upcoming);
		if (ratings != null) {
			var summary = ratings.organiserSummaries(java.util.List.of(org.getId()))
					.getOrDefault(org.getId(), za.vula.api.ratings.EventRatingService.Summary.NONE);
			view.put("organiserAverageRating", summary.average());
			view.put("organiserRatingCount", summary.count());
		}
		if (viewerId != null) {
			view.put("following", follows.existsByUserIdAndOrganizerId(viewerId, org.getId()));
		}
		return view;
	}

	@Transactional
	public void onEventPublished(Event event) {
		Organizer org = organizers.findById(event.getOrganizerId()).orElse(null);
		if (org == null) return;
		String body = org.getBusinessName() + " listed " + event.getTitle() + ". Open Azantix to see it.";
		for (OrganizerFollow row : follows.findByOrganizerId(org.getId())) {
			if (row.getUserId().equals(org.getUserId())) continue;
			users.findById(row.getUserId()).ifPresent(follower -> note(follower, "organiser_event", body));
		}
	}

	private void note(User user, String template, String body) {
		notify.inApp(user, template, body);
		if (NotifyService.deliverOnWhatsApp(user)) {
			notify.whatsapp(user, template, body);
		}
	}

	private String organiserSlug(Organizer org) {
		if (org.getSlug() != null && !org.getSlug().isBlank()) {
			return org.getSlug();
		}
		String name = org.getBusinessName() == null ? "organiser" : org.getBusinessName();
		String base = name.toLowerCase(java.util.Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
		if (base.isBlank()) base = "organiser";
		String slug = base + "-" + org.getId().toString().substring(0, 8);
		org.setSlug(slug);
		organizers.save(org);
		return slug;
	}

	public Map<String, Object> walletPass(User user, UUID ticketId) {
		Ticket t = tickets.findById(ticketId).orElseThrow(() -> ApiException.notFound("Ticket not found"));
		if (!t.getUserId().equals(user.getId()) && !AccessPolicy.isAdmin(user.getRole())) {
			throw ApiException.forbidden("Not your ticket");
		}
		Event e = events.findById(t.getEventId()).orElseThrow();
		TicketType tt = types.findById(t.getTicketTypeId()).orElseThrow();
		int window = Util.qrWindow(OffsetDateTime.now(), props.qr().windowHours());
		OffsetDateTime unseals = SealRules.effective(t.getUnsealsAt(), e.getStartDateTime(), e.getSealHoursBefore());
		boolean showCode = SealRules.showCode(unseals, OffsetDateTime.now()) && "valid".equals(t.getStatus());
		String qr = showCode
				? Util.qrPayload(t.getId().toString(), t.getEventId().toString(), t.getQrSeed(), window, props.qr().hmacSecret())
				: "";
		String uid = t.getBookingReference();
		String ics = "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//Azantix//Ticket//EN\nBEGIN:VEVENT\nUID:" + uid
				+ "@" + WebOrigin.host(props.publicWeb()) + "\nSUMMARY:" + e.getTitle() + "\nDTSTART:" + e.getStartDateTime().format(ICS)
				+ "\nDTEND:" + e.getEndDateTime().format(ICS) + "\nLOCATION:" + e.getVenueName() + ", " + e.getCity()
				+ "\nDESCRIPTION:Show this Azantix QR at the gate. Ref " + t.getBookingReference()
				+ "\nEND:VEVENT\nEND:VCALENDAR\n";
		Map<String, Object> m = new HashMap<>();
		m.put("format", "evtix-wallet-1");
		m.put("serialNumber", t.getBookingReference());
		m.put("organizationName", "Azantix");
		m.put("description", e.getTitle() + " · " + tt.getName());
		m.put("foregroundColor", "rgb(246,239,227)");
		m.put("backgroundColor", "rgb(12,9,6)");
		m.put("labelColor", "rgb(228,185,59)");
		m.put("sealed", !showCode);
		m.put("unsealsAt", unseals == null ? "" : unseals.toString());
		if (showCode) {
			m.put("qrData", qr);
		}
		m.put("bookingReference", t.getBookingReference());
		m.put("ticketType", tt.getName());
		m.put("status", t.getStatus());
		m.put("event", Map.of("title", e.getTitle(), "venueName", e.getVenueName(), "city", e.getCity(),
				"startDateTime", e.getStartDateTime(), "endDateTime", e.getEndDateTime(),
				"bannerImageUrl", e.getBannerImageUrl() == null ? "" : e.getBannerImageUrl()));
		m.put("ics", ics);
		m.put("googleWalletSaveUrl", "/tickets/" + t.getId() + "?wallet=google");
		Map<String, Object> signed = walletSigner.sign(m);
		boolean real = Boolean.TRUE.equals(signed.get("signed"));
		if (real) {
			m.put("applePassUrl", signed.get("applePassUrl"));
			m.put("googleSaveUrl", signed.get("googleSaveUrl"));
			m.put("appleWalletHint", "Add the signed .pkpass to Apple Wallet. Google Wallet JWT is attached.");
		} else {
			m.put("appleWalletHint",
					"Apple .pkpass / Google JWT need certs in wallet/. Until then this is a signed-ready JSON pass + ICS. Drop Apple PEM + Google service account into secrets/.");
		}
		m.put("signed", real);
		return m;
	}

	private PromoCode loadPromo(String code, UUID eventId, BigDecimal subtotal) {
		PromoCode p = promos.findByCodeIgnoreCase(code.trim())
				.orElseThrow(() -> ApiException.notFound("Promo code not found"));
		if (!p.isActive()) {
			throw ApiException.bad("This code is off");
		}
		if (p.getExpiresAt() != null && p.getExpiresAt().isBefore(OffsetDateTime.now())) {
			throw ApiException.bad("This code has expired");
		}
		if (p.getEventId() != null && eventId != null && !p.getEventId().equals(eventId)) {
			throw ApiException.bad("This code is for a different event");
		}
		if (p.getMaxRedemptions() != null && p.getRedemptionCount() >= p.getMaxRedemptions()) {
			throw ApiException.bad("This code is sold out");
		}
		if (p.getMinSubtotal() != null && subtotal.compareTo(p.getMinSubtotal()) < 0) {
			throw ApiException.bad("Spend at least R" + p.getMinSubtotal() + " to use this code");
		}
		return p;
	}

	/** The promo won: tickets go back to the full price (the promo comes off that) and the sale allowance is freed. */
	private void restoreFullPrices(Order order) {
		if (orderItems == null) return;
		for (za.vula.api.domain.OrderItem item : orderItems.findByOrderId(order.getId())) {
			if (item.getSaleQuantity() <= 0 || item.getFullUnitPrice() == null) continue;
			int freed = item.getSaleQuantity();
			types.findById(item.getTicketTypeId()).ifPresent(tt -> {
				tt.setSaleUsed(Math.max(0, tt.getSaleUsed() - freed));
				types.save(tt);
			});
			item.setUnitPrice(item.getFullUnitPrice());
			item.setTotalPrice(Util.money(item.getFullUnitPrice().multiply(BigDecimal.valueOf(item.getQuantity()))));
			item.setSaleQuantity(0);
			orderItems.save(item);
		}
	}

	private void reprice(Order order) {
		BigDecimal fee = order.getPlatformFee();
		// The music-rights levy and bar-tab add-ons are part of what the buyer pays; a promo or credit never drops them.
		BigDecimal total = order.getSubtotal().subtract(nz(order.getDiscountAmount())).add(fee)
				.add(nz(order.getRightsLevy())).add(nz(order.getAddonsTotal()))
				.subtract(nz(order.getCreditApplied()));
		if (total.signum() < 0) {
			total = BigDecimal.ZERO;
		}
		order.setTotal(Util.money(total));
	}

	private Map<String, Object> promoView(PromoCode p) {
		Map<String, Object> m = new HashMap<>();
		m.put("id", p.getId());
		m.put("code", p.getCode());
		m.put("discountType", p.getDiscountType());
		m.put("value", p.getValue());
		m.put("eventId", p.getEventId());
		m.put("maxRedemptions", p.getMaxRedemptions());
		m.put("redemptionCount", p.getRedemptionCount());
		m.put("active", p.isActive());
		return m;
	}

	private Map<String, Object> listingView(ResaleListing listing, Event event, TicketType tt) {
		BigDecimal cap = za.vula.api.resale.FairResale.cap(listing.getFaceValue(), event.getResaleMaxMarkupPct());
		Map<String, Object> m = new HashMap<>();
		m.put("id", listing.getId());
		m.put("resaleMaxMarkupPct", event.getResaleMaxMarkupPct());
		m.put("reservedUntil", listing.getReservedUntil());
		m.put("status", listing.getStatus());
		m.put("askingPrice", listing.getAskingPrice());
		m.put("faceValue", listing.getFaceValue());
		m.put("maxAsk", cap);
		m.put("qrReissued", true);
		m.put("ticketType", tt.getName());
		m.put("ticketId", listing.getTicketId());
		m.put("newTicketId", listing.getNewTicketId());
		m.put("event", Map.of("id", event.getId(), "title", event.getTitle(), "slug", event.getSlug(),
				"venueName", event.getVenueName(), "city", event.getCity(),
				"startDateTime", event.getStartDateTime(),
				"bannerImageUrl", event.getBannerImageUrl() == null ? "" : event.getBannerImageUrl()));
		return m;
	}

	private static BigDecimal nz(BigDecimal v) {
		return v == null ? BigDecimal.ZERO : v;
	}
}

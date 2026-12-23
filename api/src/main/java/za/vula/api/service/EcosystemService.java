package za.vula.api.service;

import za.vula.api.security.AccessPolicy;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.campus.CampusAccess;
import za.vula.api.campus.UniversityDirectory;
import za.vula.api.common.ApiException;
import za.vula.api.common.MemoryImage;
import za.vula.api.common.MemoryRules;
import za.vula.api.common.PhoneMask;
import za.vula.api.common.SplitAccess;
import za.vula.api.common.WebOrigin;
import za.vula.api.config.VulaProperties;
import za.vula.api.payments.PaymentRails;
import za.vula.api.common.PhaseMath;
import za.vula.api.common.Util;
import za.vula.api.domain.DrinkItem;
import za.vula.api.domain.Event;
import za.vula.api.domain.MemoryPost;
import za.vula.api.domain.OrganizerAdvance;
import za.vula.api.domain.ServiceBid;
import za.vula.api.domain.ServiceJob;
import za.vula.api.domain.ServiceMilestone;
import za.vula.api.domain.ServiceVendor;
import za.vula.api.domain.Stokvel;
import za.vula.api.domain.StokvelContribution;
import za.vula.api.domain.StokvelMember;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.User;
import za.vula.api.domain.Venue;
import za.vula.api.repo.DrinkItemRepo;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.MemoryPostRepo;
import za.vula.api.domain.Order;
import za.vula.api.domain.OrderAddon;
import za.vula.api.repo.OrderAddonRepo;
import za.vula.api.repo.OrderRepo;
import za.vula.api.repo.OrganizerAdvanceRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.ServiceBidRepo;
import za.vula.api.repo.ServiceJobRepo;
import za.vula.api.repo.ServiceMilestoneRepo;
import za.vula.api.repo.ServiceVendorRepo;
import za.vula.api.repo.StokvelContributionRepo;
import za.vula.api.repo.StokvelMemberRepo;
import za.vula.api.repo.StokvelRepo;
import za.vula.api.repo.TicketRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.repo.VenueRepo;

@Service
public class EcosystemService {
	@org.springframework.beans.factory.annotation.Autowired
	private za.vula.api.service.RoleService roleService;
	private final VenueRepo venues;
	private final ServiceVendorRepo vendors;
	private final ServiceJobRepo jobs;
	private final ServiceBidRepo bids;
	private final ServiceMilestoneRepo milestones;
	private final StokvelRepo stokvels;
	private final StokvelMemberRepo members;
	private final StokvelContributionRepo contributions;
	private final MemoryPostRepo memories;
	private final DrinkItemRepo drinks;
	private final OrganizerAdvanceRepo advances;
	private final EventRepo events;
	private final OrganizerRepo organizers;
	private final TicketTypeRepo types;
	private final UserRepo users;
	private final OrderRepo orders;
	private final OrderAddonRepo addons;
	private final NotifyService notify;
	private final TicketRepo tickets;
	private final VulaProperties props;

	public EcosystemService(VenueRepo venues, ServiceVendorRepo vendors, ServiceJobRepo jobs, ServiceBidRepo bids,
			ServiceMilestoneRepo milestones, StokvelRepo stokvels, StokvelMemberRepo members,
			StokvelContributionRepo contributions, MemoryPostRepo memories, DrinkItemRepo drinks,
			OrganizerAdvanceRepo advances, EventRepo events, OrganizerRepo organizers, TicketTypeRepo types,
			UserRepo users, OrderRepo orders, OrderAddonRepo addons, NotifyService notify, TicketRepo tickets,
			VulaProperties props) {
		this.venues = venues;
		this.vendors = vendors;
		this.jobs = jobs;
		this.bids = bids;
		this.milestones = milestones;
		this.stokvels = stokvels;
		this.members = members;
		this.contributions = contributions;
		this.memories = memories;
		this.drinks = drinks;
		this.advances = advances;
		this.events = events;
		this.organizers = organizers;
		this.types = types;
		this.users = users;
		this.orders = orders;
		this.addons = addons;
		this.notify = notify;
		this.tickets = tickets;
		this.props = props;
	}

	public Map<String, Object> meta() {
		return Map.of(
				"fx", PhaseMath.FX,
				"countries", List.of(
						Map.of("code", "ZA", "name", "South Africa", "currency", "ZAR", "rails", PaymentRails.forCountry("ZA")),
						Map.of("code", "NG", "name", "Nigeria", "currency", "NGN", "rails", PaymentRails.forCountry("NG")),
						Map.of("code", "KE", "name", "Kenya", "currency", "KES", "rails", PaymentRails.forCountry("KE"))),
				"campuses", UniversityDirectory.names(),
				"activities", za.vula.api.campus.ActivityMatch.ACTIVITIES,
				"cities", List.of("Johannesburg", "Soweto", "Cape Town", "Durban", "Lagos", "Nairobi", "Alexandra"),
				"communities", List.of("campus", "nightlife", "gospel", "street-sport", "jazz", "afrobeats"),
				"note", "ZAR uses Peach (card, Capitec Pay, EFT, SnapScan, 1Voucher). NGN uses Paystack. KES uses M-Pesa STK. An order stays unpaid until a signed webhook. If keys are missing, payment is not configured.");
	}

	public Map<String, Object> venuePortal(String slug) {
		Venue v = venues.findBySlug(slug).orElseThrow(() -> ApiException.notFound("Venue not found"));
		List<Map<String, Object>> evs = new ArrayList<>();
		for (Event e : events.findByVenueSlugAndStatusOrderByStartDateTimeAsc(slug, "published")) {
			if (!CampusAccess.visible(e.isStudentGated(), e.getCampus(), false, null)) {
				continue;
			}
			evs.add(Map.of("id", e.getId(), "title", e.getTitle(), "slug", e.getSlug(),
					"startDateTime", e.getStartDateTime(), "city", e.getCity(),
					"bannerImageUrl", e.getBannerImageUrl() == null ? "" : e.getBannerImageUrl()));
		}
		return Map.of("venue", Map.of("name", v.getName(), "slug", v.getSlug(), "city", v.getCity(),
				"tagline", v.getTagline() == null ? "" : v.getTagline(), "brandColor", v.getBrandColor()),
				"events", evs);
	}

	public List<Map<String, Object>> drinksFor(UUID eventId) {
		return drinks.findByEventIdAndActiveTrue(eventId).stream()
				.map(d -> Map.<String, Object>of("id", d.getId(), "name", d.getName(), "price", d.getPrice()))
				.toList();
	}

	public List<Map<String, Object>> openJobs(String trade) {
		return jobs.findByStatusOrderByCreatedAtDesc("open").stream()
				.filter(j -> trade == null || trade.isBlank() || j.getTrade().equalsIgnoreCase(trade))
				.map(this::jobCard)
				.toList();
	}

	@Transactional
	public ServiceVendor applyVendor(User user, Map<String, Object> body) {
		vendors.findByUserId(user.getId()).ifPresent(v -> {
			throw ApiException.conflict("You already have a vendor profile");
		});
		ServiceVendor v = new ServiceVendor();
		v.setUserId(user.getId());
		v.setTrade(za.vula.api.common.VendorRules.trade(body.get("trade")));
		v.setBusinessName(za.vula.api.common.VendorRules.name(body.get("businessName")));
		v.setCity(body.get("city") == null ? user.getProvince() : body.get("city").toString());
		v.setVerified(true);
		if (!user.grantedRoles().contains("vendor")) {
			roleService.request(user, "vendor", "Vendor sign-up: " + v.getBusinessName());
		}
		return vendors.save(v);
	}

	@Transactional
	public ServiceJob postJob(User user, Map<String, Object> body) {
		var org = organizers.findByUserId(user.getId()).orElseThrow(() -> ApiException.forbidden("Organiser only"));
		ServiceJob j = new ServiceJob();
		j.setOrganizerId(org.getId());
		if (body.get("eventId") != null && !body.get("eventId").toString().isBlank()) {
			UUID eventId = UUID.fromString(body.get("eventId").toString());
			var ev = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
			if (!org.getId().equals(ev.getOrganizerId())) {
				throw ApiException.forbidden("Not your event");
			}
			j.setEventId(eventId);
		}
		String title = za.vula.api.common.VendorRules.text(body.get("title"), 200);
		if (title == null) throw ApiException.bad("Give the brief a title");
		j.setTitle(title);
		j.setTrade(za.vula.api.common.VendorRules.trade(body.get("trade")));
		j.setBudget(za.vula.api.common.VendorRules.amount(body.get("budget"), "Budget"));
		String desc = za.vula.api.common.VendorRules.text(body.get("description"), 2000);
		j.setDescription(desc == null ? "" : desc);
		j.setStatus("open");
		return jobs.save(j);
	}

	@Transactional
	public Map<String, Object> award(User user, UUID jobId, UUID bidId) {
		var org = organizers.findByUserId(user.getId()).orElseThrow(() -> ApiException.forbidden("Organiser only"));
		ServiceJob job = jobs.findById(jobId).orElseThrow(() -> ApiException.notFound("Job not found"));
		if (!job.getOrganizerId().equals(org.getId())) {
			throw ApiException.forbidden("Not your brief");
		}
		ServiceBid bid = bids.findById(bidId).orElseThrow(() -> ApiException.notFound("Bid not found"));
		if (!jobId.equals(bid.getJobId())) {
			throw ApiException.bad("That bid is for another brief");
		}
		if (!"open".equals(job.getStatus())) {
			throw ApiException.bad("This brief is already awarded or closed");
		}
		if (!"submitted".equals(bid.getStatus())) {
			throw ApiException.bad("That bid was withdrawn");
		}
		job.setStatus("awarded");
		job.setAwardedBidId(bid.getId());
		job.setEscrowAmount(bid.getAmount());
		jobs.save(job);
		bid.setStatus("awarded");
		bids.save(bid);
		for (ServiceBid other : bids.findByJobIdOrderByAmountAsc(jobId)) {
			if (!other.getId().equals(bidId) && "submitted".equals(other.getStatus())) {
				other.setStatus("rejected");
				bids.save(other);
			}
		}
		vendors.findById(bid.getVendorId()).flatMap(v -> users.findById(v.getUserId())).ifPresent(u -> notify.whatsapp(u, "vendor_awarded",
				"Your quote for \"" + job.getTitle() + "\" was accepted. See the job and the organiser's number in your Azantix vendor portal."));
		BigDecimal half = Util.money(bid.getAmount().multiply(new BigDecimal("0.50")));
		ServiceMilestone loadIn = milestone(job.getId(), "Load-in", half);
		ServiceMilestone doors = milestone(job.getId(), "Doors / show", bid.getAmount().subtract(half));
		return Map.of("job", jobCard(job), "escrow", job.getEscrowAmount(), "milestones", List.of(msView(loadIn), msView(doors)));
	}

	@Transactional
	public Map<String, Object> releaseMilestone(User user, UUID milestoneId) {
		var org = organizers.findByUserId(user.getId()).orElseThrow(() -> ApiException.forbidden("Organiser only"));
		ServiceMilestone m = milestones.findById(milestoneId).orElseThrow(() -> ApiException.notFound("Milestone not found"));
		ServiceJob job = jobs.findById(m.getJobId()).orElseThrow();
		if (!job.getOrganizerId().equals(org.getId())) {
			throw ApiException.forbidden("Not your brief");
		}
		m.setStatus("released");
		m.setReleasedAt(OffsetDateTime.now());
		milestones.save(m);
		boolean all = milestones.findByJobIdOrderByCreatedAtAsc(job.getId()).stream().allMatch(x -> "released".equals(x.getStatus()));
		if (all) {
			job.setStatus("complete");
			job.setEscrowAmount(BigDecimal.ZERO);
			jobs.save(job);
		}
		return Map.of("milestone", msView(m), "jobStatus", job.getStatus());
	}

	@Transactional
	public Stokvel createStokvel(User leader, Map<String, Object> body) {
		UUID typeId = UUID.fromString(body.get("ticketTypeId").toString());
		TicketType tt = types.findById(typeId).orElseThrow(() -> ApiException.notFound("Ticket type not found"));
		int tickets = Integer.parseInt(body.get("targetTickets").toString());
		Stokvel s = new Stokvel();
		s.setLeaderId(leader.getId());
		s.setEventId(tt.getEventId());
		s.setTicketTypeId(tt.getId());
		s.setName(String.valueOf(body.get("name")));
		s.setTargetTickets(tickets);
		Event priced = events.findById(tt.getEventId()).orElseThrow();
		BigDecimal face = tt.getPrice().multiply(BigDecimal.valueOf(tickets));
		BigDecimal fee = priced.isFeeAbsorbed() || face.signum() == 0 ? BigDecimal.ZERO
				: Util.platformFeeCoveringWhatsapp(face, tickets, props.platform().feePercentage(),
						props.platform().feeFixed(), props.platform().whatsappCost());
		s.setTargetAmount(Util.money(face.add(fee)));
		s.setStatus("saving");
		s = stokvels.save(s);
		addMember(s, leader.getId(), leader.getPhone());
		if (body.get("phones") instanceof List<?> list) {
			for (Object p : list) {
				addMember(s, null, Util.normalizePhone(p.toString()));
			}
		}
		return s;
	}

	@Transactional
	public Map<String, Object> contribute(User user, UUID stokvelId, BigDecimal amount, String method) {
		Stokvel s = stokvels.findById(stokvelId).orElseThrow(() -> ApiException.notFound("Stokvel not found"));
		requirePool(s, user);
		StokvelMember member = members.findByStokvelIdAndPhone(stokvelId, user.getPhone())
				.orElseGet(() -> addMember(s, user.getId(), user.getPhone()));
		member.setUserId(user.getId());
		member.setContributed(nz(member.getContributed()).add(amount));
		members.save(member);
		StokvelContribution c = new StokvelContribution();
		c.setStokvelId(stokvelId);
		c.setMemberId(member.getId());
		c.setAmount(Util.money(amount));
		c.setMethod(method == null ? "eft" : method);
		contributions.save(c);
		BigDecimal pooled = members.findByStokvelId(stokvelId).stream().map(m -> nz(m.getContributed()))
				.reduce(BigDecimal.ZERO, BigDecimal::add);
		Event event = events.findById(s.getEventId()).orElseThrow();
		notify.whatsapp(user, "stokvel_reminder",
				"Your " + s.getName() + " stokvel recorded R" + Util.money(amount) + ".",
				Map.of("1", s.getName(), "2", Util.money(amount).toPlainString(), "3", event.getTitle()));
		if (pooled.compareTo(s.getTargetAmount()) >= 0) {
			s.setStatus("funded");
			stokvels.save(s);
			notify.whatsapp(user, "stokvel_funded",
					s.getName() + " hit R" + s.getTargetAmount() + ". Buy the tickets before they vanish.");
		}
		return stokvelView(s, user);
	}

	@Transactional
	public Map<String, Object> joinStokvel(User user, UUID stokvelId) {
		Stokvel s = stokvels.findById(stokvelId).orElseThrow(() -> ApiException.notFound("Stokvel not found"));
		members.findByStokvelIdAndPhone(stokvelId, user.getPhone()).orElseGet(() -> addMember(s, user.getId(), user.getPhone()));
		return stokvelView(s, user);
	}

	public Map<String, Object> stokvelView(Stokvel s, User viewer) {
		if (viewer == null || !poolMember(s, viewer)) {
			throw ApiException.forbidden("Only the pool can see this stokvel");
		}
		return stokvelBody(s, viewer.getId().equals(s.getLeaderId()));
	}

	public Map<String, Object> stokvelView(Stokvel s) {
		return stokvelCard(s);
	}

	private Map<String, Object> stokvelCard(Stokvel s) {
		Event e = events.findById(s.getEventId()).orElseThrow();
		BigDecimal pooled = pooled(s);
		String url = WebOrigin.join(props.publicWeb(), "/stokvels/" + s.getId());
		return Map.of("id", s.getId(), "name", s.getName(), "status", s.getStatus(),
				"targetAmount", s.getTargetAmount(), "pooled", Util.money(pooled),
				"targetTickets", s.getTargetTickets(),
				"event", Map.of("id", e.getId(), "title", e.getTitle(), "slug", e.getSlug()),
				"shareUrl", url);
	}

	private Map<String, Object> stokvelBody(Stokvel s, boolean leader) {
		Event e = events.findById(s.getEventId()).orElseThrow();
		TicketType tt = types.findById(s.getTicketTypeId()).orElseThrow();
		List<Map<String, Object>> ms = new ArrayList<>();
		BigDecimal pooled = BigDecimal.ZERO;
		for (StokvelMember m : members.findByStokvelId(s.getId())) {
			pooled = pooled.add(nz(m.getContributed()));
			ms.add(Map.of("phone", PhoneMask.show(m.getPhone(), leader), "contributed", nz(m.getContributed()), "status", m.getStatus()));
		}
		String url = WebOrigin.join(props.publicWeb(), "/stokvels/" + s.getId());
		Map<String, Object> view = new HashMap<>();
		view.put("id", s.getId());
		view.put("name", s.getName());
		view.put("status", s.getStatus());
		view.put("targetAmount", s.getTargetAmount());
		view.put("pooled", Util.money(pooled));
		view.put("targetTickets", s.getTargetTickets());
		view.put("event", Map.of("id", e.getId(), "title", e.getTitle(), "slug", e.getSlug()));
		view.put("ticketType", Map.of("id", tt.getId(), "name", tt.getName(), "price", tt.getPrice()));
		view.put("members", ms);
		view.put("leader", leader);
		view.put("shareUrl", url);
		return view;
	}

	public List<Map<String, Object>> publicStokvels() {
		return stokvels.findByStatusOrderByCreatedAtDesc("saving").stream().map(this::stokvelCard).toList();
	}

	private boolean poolMember(Stokvel s, User viewer) {
		List<UUID> ids = new ArrayList<>();
		List<String> phones = new ArrayList<>();
		for (StokvelMember m : members.findByStokvelId(s.getId())) {
			if (m.getUserId() != null) ids.add(m.getUserId());
			phones.add(m.getPhone());
		}
		return SplitAccess.canRead(viewer.getId(), s.getLeaderId(), ids, phones, viewer.getPhone());
	}

	private void requirePool(Stokvel s, User viewer) {
		if (!poolMember(s, viewer)) {
			throw ApiException.forbidden("Join this stokvel before paying in");
		}
	}

	private BigDecimal pooled(Stokvel s) {
		return members.findByStokvelId(s.getId()).stream().map(m -> nz(m.getContributed())).reduce(BigDecimal.ZERO, BigDecimal::add);
	}

	/** Legacy memory URLs are public-event only; new campus uploads use protected event photos. */
	private Event publicMemoryEvent(UUID eventId) {
		Event e = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		if (!"published".equals(e.getStatus()) || e.isStudentGated()) throw ApiException.notFound("Event not found");
		return e;
	}

	public List<Map<String, Object>> memories(UUID eventId, User viewer) {
		publicMemoryEvent(eventId);
		return memories.findByEventIdAndStatusOrderByCreatedAtDesc(eventId, "approved").stream()
				.filter(p -> p.getImageBytes() != null && p.getImageBytes().length > 0)
				.map(p -> {
					Map<String, Object> row = memoryCard(p, false);
					row.put("owned", viewer != null && viewer.getId().equals(p.getUserId()));
					return row;
				}).toList();
	}

	public List<Map<String, Object>> moderateQueue(User user, UUID eventId) {
		Event event = ownedEvent(user, eventId);
		return memories.findByEventIdOrderByCreatedAtDesc(event.getId()).stream().map(p -> memoryCard(p, true)).toList();
	}

	@Transactional
	public Map<String, Object> postMemory(User user, UUID eventId, String caption, String imageBase64, boolean consent, String imageUrl) {
		MemoryRules.rejectRemote(imageUrl);
		MemoryRules.requireConsent(consent);
		Event event = publicMemoryEvent(eventId);
		if (event.getEndDateTime() == null || event.getEndDateTime().isAfter(OffsetDateTime.now())) {
			throw ApiException.bad("The memory box opens after the event");
		}
		boolean holder = tickets.existsByEventIdAndUserIdAndStatusIn(eventId, user.getId(), List.of("used"));
		if (!holder) {
			throw ApiException.forbidden("Only ticket holders can add a photo");
		}
		byte[] jpeg = MemoryImage.fromBase64(imageBase64);
		MemoryPost p = new MemoryPost();
		p.setEventId(eventId);
		p.setUserId(user.getId());
		p.setCaption(caption == null ? "" : caption);
		p.setConsent(true);
		p.setDisplayLabel(MemoryRules.publicLabel(user.getFirstName()));
		p.setImageBytes(jpeg);
		p.setImageUrl(null);
		p.setStatus("pending");
		p = memories.save(p);
		return memoryCard(p, true);
	}

	public byte[] memoryPhoto(UUID id) {
		MemoryPost p = memories.findById(id).orElseThrow(() -> ApiException.notFound("Photo not found"));
		if (!"approved".equals(p.getStatus()) || p.getImageBytes() == null) {
			throw ApiException.notFound("Photo not found");
		}
		publicMemoryEvent(p.getEventId());
		return p.getImageBytes();
	}

	@Transactional
	public Map<String, Object> moderateMemory(User user, UUID eventId, UUID postId, String status) {
		ownedEvent(user, eventId);
		MemoryPost p = memories.findById(postId).orElseThrow(() -> ApiException.notFound("Photo not found"));
		if (!p.getEventId().equals(eventId)) {
			throw ApiException.notFound("Photo not found");
		}
		if (!"approved".equals(status) && !"rejected".equals(status)) {
			throw ApiException.bad("Choose approved or rejected");
		}
		p.setStatus(status);
		memories.save(p);
		return memoryCard(p, true);
	}

	@Transactional
	public Map<String, Object> deleteMemory(User user, UUID eventId, UUID postId) {
		MemoryPost p = memories.findById(postId).orElseThrow(() -> ApiException.notFound("Photo not found"));
		if (!p.getEventId().equals(eventId)) {
			throw ApiException.notFound("Photo not found");
		}
		boolean own = p.getUserId().equals(user.getId());
		boolean organiser = false;
		try {
			ownedEvent(user, eventId);
			organiser = true;
		} catch (ApiException ignored) {
		}
		if (!own && !organiser) {
			throw ApiException.forbidden("You can delete your own photo");
		}
		memories.delete(p);
		return Map.of("deleted", postId);
	}

	private Event ownedEvent(User user, UUID eventId) {
		Event event = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		var org = organizers.findByUserId(user.getId()).orElse(null);
		if (!AccessPolicy.isAdmin(user.getRole()) && (org == null || !org.getId().equals(event.getOrganizerId()))) {
			throw ApiException.forbidden("Not your event");
		}
		return event;
	}

	private Map<String, Object> memoryCard(MemoryPost p, boolean staff) {
		Map<String, Object> row = new HashMap<>();
		row.put("id", p.getId());
		row.put("caption", p.getCaption() == null ? "" : p.getCaption());
		row.put("imageUrl", p.getImageBytes() == null ? "" : "/api/v1/memories/" + p.getId() + "/photo");
		row.put("at", p.getCreatedAt());
		if (staff) {
			row.put("name", p.getDisplayLabel() == null ? "" : p.getDisplayLabel());
			row.put("userId", p.getUserId());
			row.put("status", p.getStatus());
		}
		return row;
	}

	public Map<String, Object> pricing(UUID eventId) {
		Event e = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		long days = ChronoUnit.DAYS.between(OffsetDateTime.now(), e.getStartDateTime());
		List<Map<String, Object>> rows = new ArrayList<>();
		for (TicketType t : types.findByEventIdOrderBySortOrderAsc(eventId)) {
			BigDecimal suggest = PhaseMath.suggestedPrice(t.getPrice(), t.getQuantitySold(), t.getQuantityTotal(), days);
			Map<String, Object> row = new java.util.HashMap<>(Map.of("id", t.getId(), "name", t.getName(), "price", t.getPrice(),
					"suggested", suggest, "sold", t.getQuantitySold(), "total", t.getQuantityTotal(),
					"demand", t.getQuantitySold() * 100 / Math.max(1, t.getQuantityTotal())));
			// Slow sellers get a suggested sale (R off) instead of a silent price change.
			if (suggest != null && t.getPrice() != null && suggest.compareTo(t.getPrice()) < 0) {
				row.put("suggestedSale", Map.of("discountType", "fixed", "value", t.getPrice().subtract(suggest)));
			}
			rows.add(row);
		}
		return Map.of("daysOut", days, "types", rows,
				"copy", "Rule-based suggestion, not a trained model. For slow sellers, start a time-limited sale instead of cutting the price.");
	}

	@Transactional
	public Map<String, Object> applyPricing(User user, UUID eventId) {
		var org = organizers.findByUserId(user.getId()).orElseThrow(() -> ApiException.forbidden("Organiser only"));
		Event e = events.findById(eventId).orElseThrow();
		if (!e.getOrganizerId().equals(org.getId())) {
			throw ApiException.forbidden("Not your event");
		}
		if (e != null) {
			// Prices are no longer overwritten in bulk: buyers would see no "was" price and the change never ends.
			throw ApiException.bad("Use Start a sale on a ticket type instead. The normal price stays and the sale ends on its own.");
		}
		Map<String, Object> view = pricing(eventId);
		@SuppressWarnings("unchecked")
		List<Map<String, Object>> rows = (List<Map<String, Object>>) view.get("types");
		for (Map<String, Object> row : rows) {
			types.findById(UUID.fromString(row.get("id").toString())).ifPresent(t -> {
				t.setSuggestedPrice(new BigDecimal(row.get("suggested").toString()));
				t.setPrice(t.getSuggestedPrice());
				types.save(t);
			});
		}
		return pricing(eventId);
	}

	@Transactional
	public OrganizerAdvance requestAdvance(User user) {
		var org = organizers.findByUserId(user.getId()).orElseThrow(() -> ApiException.forbidden("Organiser only"));
		int sold = events.findByOrganizerIdOrderByStartDateTimeDesc(org.getId()).stream()
				.mapToInt(e -> types.findByEventIdOrderBySortOrderAsc(e.getId()).stream().mapToInt(TicketType::getQuantitySold).sum())
				.sum();
		if (sold < 5) {
			throw ApiException.bad("Need at least 5 tickets sold before a venue-deposit advance");
		}
		BigDecimal amount = new BigDecimal("15000.00");
		OrganizerAdvance a = new OrganizerAdvance();
		a.setOrganizerId(org.getId());
		a.setAmount(amount);
		a.setStatus("paid");
		a.setNote("Demo factoring: R15k venue deposit recovered from the next 24h payouts.");
		notify.whatsapp(user, "advance_paid", "R15 000 venue-deposit advance is in your Capitec. We claw it from upcoming payouts.");
		return advances.save(a);
	}

	public List<OrganizerAdvance> myAdvances(User user) {
		var org = organizers.findByUserId(user.getId()).orElseThrow(() -> ApiException.forbidden("Organiser only"));
		return advances.findByOrganizerIdOrderByCreatedAtDesc(org.getId());
	}

	@Transactional
	@SuppressWarnings("unchecked")
	public Map<String, Object> addDrinks(User user, UUID orderId, List<Map<String, Object>> lines) {
		Order order = orders.findById(orderId).orElseThrow(() -> ApiException.notFound("Order not found"));
		if (!order.getUserId().equals(user.getId())) {
			throw ApiException.forbidden("Not your order");
		}
		if (!"held".equals(order.getStatus()) && !"payment_pending".equals(order.getStatus())) {
			throw ApiException.bad("Drinks can only be added before payment");
		}
		BigDecimal extra = BigDecimal.ZERO;
		if (lines != null) {
			for (Map<String, Object> line : lines) {
				int qty = Integer.parseInt(line.get("quantity").toString());
				if (qty <= 0) continue;
				DrinkItem d = drinks.findById(UUID.fromString(line.get("drinkItemId").toString()))
						.orElseThrow(() -> ApiException.notFound("Drink not found"));
				OrderAddon a = new OrderAddon();
				a.setOrderId(order.getId());
				a.setDrinkItemId(d.getId());
				a.setName(d.getName());
				a.setQuantity(qty);
				a.setUnitPrice(d.getPrice());
				addons.save(a);
				extra = extra.add(d.getPrice().multiply(BigDecimal.valueOf(qty)));
			}
		}
		order.setAddonsTotal(Util.money(nz(order.getAddonsTotal()).add(extra)));
		order.setTotal(Util.money(order.getTotal().add(extra)));
		orders.save(order);
		return Map.of("addonsTotal", order.getAddonsTotal(), "total", order.getTotal());
	}

	private ServiceMilestone milestone(UUID jobId, String title, BigDecimal amount) {
		ServiceMilestone m = new ServiceMilestone();
		m.setJobId(jobId);
		m.setTitle(title);
		m.setAmount(Util.money(amount));
		m.setStatus("pending");
		return milestones.save(m);
	}

	private StokvelMember addMember(Stokvel s, UUID userId, String phone) {
		return members.findByStokvelIdAndPhone(s.getId(), phone).orElseGet(() -> {
			StokvelMember m = new StokvelMember();
			m.setStokvelId(s.getId());
			m.setUserId(userId);
			m.setPhone(phone);
			m.setContributed(BigDecimal.ZERO);
			return members.save(m);
		});
	}

	private Map<String, Object> jobCard(ServiceJob j) {
		Map<String, Object> m = new HashMap<>();
		m.put("id", j.getId());
		m.put("title", j.getTitle());
		m.put("trade", j.getTrade());
		m.put("budget", j.getBudget());
		m.put("description", j.getDescription() == null ? "" : j.getDescription());
		m.put("status", j.getStatus());
		m.put("escrowAmount", j.getEscrowAmount());
		m.put("eventId", j.getEventId());
		m.put("bidCount", bids.findByJobIdOrderByAmountAsc(j.getId()).stream().filter(b -> !"withdrawn".equals(b.getStatus()) && !"rejected".equals(b.getStatus())).count());
		return m;
	}

	private Map<String, Object> bidView(ServiceBid b) {
		ServiceVendor v = vendors.findById(b.getVendorId()).orElse(null);
		return Map.of("id", b.getId(), "amount", b.getAmount(), "note", b.getNote() == null ? "" : b.getNote(),
				"status", b.getStatus(), "vendor", v == null ? "" : v.getBusinessName());
	}

	private Map<String, Object> msView(ServiceMilestone m) {
		return Map.of("id", m.getId(), "title", m.getTitle(), "amount", m.getAmount(), "status", m.getStatus());
	}

	private static BigDecimal nz(BigDecimal v) {
		return v == null ? BigDecimal.ZERO : v;
	}

	public DrinkItemRepo drinks() {
		return drinks;
	}

	public StokvelRepo stokvels() {
		return stokvels;
	}
}

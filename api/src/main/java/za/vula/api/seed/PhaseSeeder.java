package za.vula.api.seed;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.PhaseMath;
import za.vula.api.common.Util;
import za.vula.api.domain.DrinkItem;
import za.vula.api.domain.Event;
import za.vula.api.domain.MemoryPost;
import za.vula.api.domain.ServiceBid;
import za.vula.api.domain.ServiceJob;
import za.vula.api.domain.ServiceVendor;
import za.vula.api.domain.Stokvel;
import za.vula.api.domain.StokvelMember;
import za.vula.api.domain.Ticket;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.User;
import za.vula.api.domain.Venue;
import za.vula.api.repo.DrinkItemRepo;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.MemoryPostRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.ServiceBidRepo;
import za.vula.api.repo.ServiceJobRepo;
import za.vula.api.repo.ServiceVendorRepo;
import za.vula.api.repo.StokvelMemberRepo;
import za.vula.api.repo.StokvelRepo;
import za.vula.api.repo.TicketRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.repo.VenueRepo;

@Component
@Order(3)
public class PhaseSeeder implements CommandLineRunner {
	private final VenueRepo venues;
	private final UserRepo users;
	private final OrganizerRepo organizers;
	private final EventRepo events;
	private final TicketTypeRepo types;
	private final TicketRepo tickets;
	private final DrinkItemRepo drinks;
	private final MemoryPostRepo memories;
	private final ServiceVendorRepo vendors;
	private final ServiceJobRepo jobs;
	private final ServiceBidRepo bids;
	private final StokvelRepo stokvels;
	private final StokvelMemberRepo members;

	public PhaseSeeder(VenueRepo venues, UserRepo users, OrganizerRepo organizers, EventRepo events,
			TicketTypeRepo types, TicketRepo tickets, DrinkItemRepo drinks, MemoryPostRepo memories,
			ServiceVendorRepo vendors, ServiceJobRepo jobs, ServiceBidRepo bids, StokvelRepo stokvels,
			StokvelMemberRepo members) {
		this.venues = venues;
		this.users = users;
		this.organizers = organizers;
		this.events = events;
		this.types = types;
		this.tickets = tickets;
		this.drinks = drinks;
		this.memories = memories;
		this.vendors = vendors;
		this.jobs = jobs;
		this.bids = bids;
		this.stokvels = stokvels;
		this.members = members;
	}

	@Override
	@Transactional
	public void run(String... args) {
		if (venues.count() > 0) {
			for (Venue v : venues.findAll()) {
				if (v.getTagline() != null && v.getTagline().contains("Vula")) {
					v.setTagline(v.getTagline().replace("Vula", "EvTix"));
					venues.save(v);
				}
			}
			return;
		}
		User nomsa = users.findByPhone("0821111111").orElse(null);
		if (nomsa == null) {
			return;
		}
		var org = organizers.findByUserId(nomsa.getId()).orElseThrow();
		User thabo = users.findByPhone("0822222222").orElseThrow();
		thabo.setCampus("Wits");
		thabo.setCampusEmail("thabo.mokoena@students.wits.ac.za");
		thabo.setCampusVerified(true);
		users.save(thabo);

		User vendorUser = users.findByPhone("0825555555").orElseGet(() -> {
			User u = new User();
			u.setPhone("0825555555");
			u.setFirstName("Bongani");
			u.setLastName("Radebe");
			u.setEmail("bongani@vula.test");
			u.setRole("vendor");
			u.setProvince("Gauteng");
			u.setActive(true);
			return users.save(u);
		});

		Venue orbit = venue(org.getId(), "The Orbit", "the-orbit", "Johannesburg",
				"Braamfontein’s listening room. White-label nights on EvTix.");
		venue(org.getId(), "Uncle Tom's Community Centre", "uncle-toms", "Soweto", "Gospel, brass, and a street that sings back.");

		for (Event e : events.findAll()) {
			if (e.getTitle().startsWith("Amapiano")) {
				e.setVenueSlug(orbit.getSlug());
				e.setMusicRights(true);
				e.setCommunity("nightlife");
				e.setWhiteLabel(true);
				e.setCountry("ZA");
				e.setCurrency("ZAR");
				events.save(e);
				drink(e, "Savanna Dry", "35");
				drink(e, "Coca-Cola", "25");
				drink(e, "Still water", "15");
			}
			if (e.getTitle().startsWith("Wits")) {
				e.setCampus("Wits");
				e.setStudentGated(true);
				e.setCommunity("campus");
				events.save(e);
				types.findByEventIdOrderBySortOrderAsc(e.getId()).stream()
						.filter(t -> t.getName().toLowerCase().contains("student"))
						.forEach(t -> {
							t.setStudentOnly(true);
							types.save(t);
						});
			}
			if (e.getTitle().startsWith("Soweto Gospel") || e.getTitle().contains("Jazz") || e.getTitle().contains("Amapiano")) {
				e.setMusicRights(true);
				events.save(e);
			}
		}

		for (Ticket t : tickets.findAll()) {
			if (t.getNfcUid() == null) {
				t.setNfcUid(PhaseMath.nfcUid(t.getBookingReference()));
				tickets.save(t);
			}
		}

		OffsetDateTime t0 = OffsetDateTime.now(ZoneOffset.ofHours(1)).plusDays(12).withHour(21).withMinute(0).withSecond(0).withNano(0);
		Event lagos = event(org.getId(), "Afrobeats Rooftop — Lagos",
				"Wizkid-adjacent energy, generators on standby, and a view of the lagoon. Paystack and card at checkout.",
				"nightlife", t0, "Terra Kulture roof", "Tiamiyu Savage St, Victoria Island", "Lagos",
				"NG", "NGN", new BigDecimal("6.428100"), new BigDecimal("3.421900"),
				"https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1600&q=80");
		type(lagos, "General", "12000", 400);
		type(lagos, "VIP Table", "45000", 40);

		Event nairobi = event(org.getId(), "Karura Sundowner",
				"Acoustic sets under the trees. Lipa Na M-Pesa at the gate if the card machine dies.",
				"music", t0.plusDays(5).withHour(16), "Karura Forest", "Limuru Rd, Nairobi", "Nairobi",
				"KE", "KES", new BigDecimal("-1.234100"), new BigDecimal("36.818500"),
				"https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=1600&q=80");
		type(nairobi, "Forest GA", "1500", 600);
		type(nairobi, "Picnic Deck", "3500", 80);

		ServiceVendor vendor = new ServiceVendor();
		vendor.setUserId(vendorUser.getId());
		vendor.setTrade("sound");
		vendor.setBusinessName("Braam Sound Co-op");
		vendor.setCity("Johannesburg");
		vendor.setVerified(true);
		vendor = vendors.save(vendor);

		Event amapiano = events.findAll().stream().filter(e -> e.getTitle().startsWith("Amapiano")).findFirst().orElseThrow();
		ServiceJob job = new ServiceJob();
		job.setOrganizerId(org.getId());
		job.setEventId(amapiano.getId());
		job.setTitle("Amapiano After Dark — PA + monitors");
		job.setTrade("sound");
		job.setBudget(new BigDecimal("18000"));
		job.setDescription("Full stack, two delay speakers on De Korte, generator-safe. Load-in 14:00.");
		job.setStatus("open");
		job = jobs.save(job);
		ServiceBid bid = new ServiceBid();
		bid.setJobId(job.getId());
		bid.setVendorId(vendor.getId());
		bid.setAmount(new BigDecimal("16500"));
		bid.setNote("Includes a tech for the night and a spare mixer.");
		bids.save(bid);

		Event gospel = events.findAll().stream().filter(e -> e.getTitle().startsWith("Soweto")).findFirst().orElseThrow();
		TicketType family = types.findByEventIdOrderBySortOrderAsc(gospel.getId()).stream()
				.filter(t -> t.getName().toLowerCase().contains("family")).findFirst()
				.orElse(types.findByEventIdOrderBySortOrderAsc(gospel.getId()).get(0));
		Stokvel pool = new Stokvel();
		pool.setLeaderId(thabo.getId());
		pool.setEventId(gospel.getId());
		pool.setTicketTypeId(family.getId());
		pool.setName("Orlando choir stokvel");
		pool.setTargetTickets(4);
		pool.setTargetAmount(family.getPrice().multiply(new BigDecimal("4")));
		pool.setStatus("saving");
		pool = stokvels.save(pool);
		StokvelMember m = new StokvelMember();
		m.setStokvelId(pool.getId());
		m.setUserId(thabo.getId());
		m.setPhone(thabo.getPhone());
		m.setContributed(new BigDecimal("200"));
		members.save(m);

		MemoryPost p = new MemoryPost();
		p.setEventId(amapiano.getId());
		p.setUserId(thabo.getId());
		p.setCaption("Last season at The Orbit. Bring back the log drums.");
		p.setImageUrl("https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=900&q=80");
		memories.save(p);
	}

	private Venue venue(java.util.UUID orgId, String name, String slug, String city, String tagline) {
		Venue v = new Venue();
		v.setOrganizerId(orgId);
		v.setName(name);
		v.setSlug(slug);
		v.setCity(city);
		v.setCountry("ZA");
		v.setTagline(tagline);
		v.setBrandColor("#e4b93b");
		return venues.save(v);
	}

	private Event event(java.util.UUID orgId, String title, String desc, String cat, OffsetDateTime start,
			String venue, String address, String city, String country, String currency, BigDecimal lat, BigDecimal lng,
			String banner) {
		Event e = new Event();
		e.setOrganizerId(orgId);
		e.setTitle(title);
		e.setSlug(Util.slugify(title));
		e.setDescription(desc);
		e.setCategory(cat);
		e.setBannerImageUrl(banner);
		e.setStartDateTime(start);
		e.setEndDateTime(start.plusHours(6));
		e.setVenueName(venue);
		e.setVenueAddress(address);
		e.setCity(city);
		e.setCountry(country);
		e.setCurrency(currency);
		e.setLat(lat);
		e.setLng(lng);
		e.setAgeRestriction("18+");
		e.setStatus("published");
		e.setPublishedAt(OffsetDateTime.now().minusDays(2));
		e.setMusicRights(true);
		e.setCommunity(cat);
		return events.save(e);
	}

	private TicketType type(Event e, String name, String price, int qty) {
		TicketType t = new TicketType();
		t.setEventId(e.getId());
		t.setName(name);
		t.setPrice(new BigDecimal(price));
		t.setQuantityTotal(qty);
		t.setQuantityAvailable(qty);
		t.setActive(true);
		t.setMaxPerOrder(8);
		t = types.save(t);
		e.setTotalCapacity(e.getTotalCapacity() + qty);
		events.save(e);
		return t;
	}

	private void drink(Event e, String name, String price) {
		DrinkItem d = new DrinkItem();
		d.setEventId(e.getId());
		d.setName(name);
		d.setPrice(new BigDecimal(price));
		d.setActive(true);
		drinks.save(d);
	}
}

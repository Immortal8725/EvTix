package za.vula.api.seed;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.PhaseMath;
import za.vula.api.domain.DrinkItem;
import za.vula.api.domain.Event;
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
@ConditionalOnProperty(prefix = "vula", name = "demo", havingValue = "true")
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
					v.setTagline(v.getTagline().replace("Vula", "Azantix"));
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
			u.grantRole("vendor");
			u.setRole("vendor");
			u.setProvince("Gauteng");
			u.setActive(true);
			return users.save(u);
		});

		Venue orbit = venue(org.getId(), "The Orbit", "the-orbit", "Johannesburg",
				"Braamfontein’s listening room. White-label nights on Azantix.");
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

		// Demo events are South Africa only. The API still supports other countries.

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

		// Memory photos are uploads from ticket holders. Nothing is pre-filled.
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

	private void drink(Event e, String name, String price) {
		DrinkItem d = new DrinkItem();
		d.setEventId(e.getId());
		d.setName(name);
		d.setPrice(new BigDecimal(price));
		d.setActive(true);
		drinks.save(d);
	}
}

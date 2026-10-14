package za.vula.api.seed;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.Util;
import za.vula.api.domain.Event;
import za.vula.api.domain.Order;
import za.vula.api.domain.OrderItem;
import za.vula.api.domain.Organizer;
import za.vula.api.domain.Payout;
import za.vula.api.domain.Staff;
import za.vula.api.domain.Ticket;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.User;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrderItemRepo;
import za.vula.api.repo.OrderRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.PayoutRepo;
import za.vula.api.repo.StaffRepo;
import za.vula.api.repo.TicketRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.repo.UserRepo;

/** Seeds demo accounts and events. Only runs when VULA_DEMO=true, which production refuses (StartupGuard). */
@Component
@ConditionalOnProperty(prefix = "vula", name = "demo", havingValue = "true")
public class DemoSeeder implements CommandLineRunner {
	private final UserRepo users;
	private final OrganizerRepo organizers;
	private final EventRepo events;
	private final TicketTypeRepo types;
	private final TicketRepo tickets;
	private final OrderRepo orders;
	private final OrderItemRepo items;
	private final StaffRepo staff;
	private final PayoutRepo payouts;
	private final PasswordEncoder encoder;

	public DemoSeeder(UserRepo users, OrganizerRepo organizers, EventRepo events, TicketTypeRepo types,
			TicketRepo tickets, OrderRepo orders, OrderItemRepo items, StaffRepo staff, PayoutRepo payouts,
			PasswordEncoder encoder) {
		this.users = users;
		this.organizers = organizers;
		this.events = events;
		this.types = types;
		this.tickets = tickets;
		this.orders = orders;
		this.items = items;
		this.staff = staff;
		this.payouts = payouts;
		this.encoder = encoder;
	}

	@Override
	@Transactional
	public void run(String... args) {
		if (users.findByPhone("0820000000").isPresent()) {
			return;
		}
		User admin = user("0820000000", "Lerato", "Dlamini", "admin", "Gauteng");
		users.save(admin);

		User nomsa = user("0821111111", "Nomsa", "Khumalo", "organizer", "Gauteng");
		User thabo = user("0822222222", "Thabo", "Mokoena", "buyer", "Gauteng");
		User sipho = user("0823333333", "Sipho", "Ndlovu", "buyer", "Gauteng");
		User pending = user("0824444444", "Aisha", "Patel", "buyer", "Western Cape");

		Organizer org = new Organizer();
		org.setUserId(nomsa.getId());
		org.setBusinessName("Nomsa Live");
		org.setBusinessType("company");
		org.setCipcNumber("2021/884221/07");
		org.setBankName("Capitec");
		org.setBankAccountLast4("4412");
		org.setBankAccountHolder("Nomsa Live Pty Ltd");
		org.setBankBranchCode("470010");
		org.setContactEmail("nomsa@vula.test");
		org.setStatus("approved");
		org.setApprovedAt(OffsetDateTime.now());
		org.setPayoutPreference("fast_24h");
		org = organizers.save(org);

		Organizer wait = new Organizer();
		wait.setUserId(pending.getId());
		wait.setBusinessName("Cape Crowd");
		wait.setBusinessType("individual");
		wait.setBankName("FNB");
		wait.setBankAccountLast4("0091");
		wait.setBankAccountHolder("Aisha Patel");
		wait.setBankBranchCode("250655");
		wait.setContactEmail("aisha@vula.test");
		wait.setStatus("pending_review");
		organizers.save(wait);

		OffsetDateTime t0 = OffsetDateTime.now(ZoneOffset.ofHours(2)).plusDays(18).withHour(20).withMinute(0).withSecond(0).withNano(0);

		Event amapiano = event(org, "Amapiano After Dark — Braamfontein",
				"The sound system is already in the van. Piano keys, log drums, and a Braam street that does not sleep. Early bird until it is gone.",
				"nightlife", t0, t0.plusHours(6), "The Orbit", "81 De Korte St, Braamfontein", "Johannesburg",
				new BigDecimal("-26.192800"), new BigDecimal("28.033700"), "18+",
				"https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1600&q=80");
		TicketType ga = type(amapiano, "General Admission", "350", 400, "Floor access, one complimentary drink token.");
		TicketType vip = type(amapiano, "VIP Lounge", "850", 80, "Elevated deck, skip queue, two drink tokens.");
		type(amapiano, "Early Bird", "220", 60, "Same as GA. First 60 only.");

		Event gospel = event(org, "Soweto Gospel Experience",
				"Mass choir, brass, and the kind of night that fills a hall and then the street outside. Doors 16:00. Families welcome.",
				"religious", t0.plusDays(6).withHour(16), t0.plusDays(6).withHour(21),
				"Uncle Tom's Community Centre", "Mphuthi St, Orlando West, Soweto", "Soweto",
				new BigDecimal("-26.238900"), new BigDecimal("27.908000"), "none",
				"https://images.unsplash.com/photo-1507692049790-de58290a4334?auto=format&fit=crop&w=1600&q=80");
		type(gospel, "General Admission", "150", 600, "Open seating.");
		type(gospel, "Family Pack (4)", "480", 80, "Four seats together.");

		Event wits = event(org, "Wits Spring Festival",
				"Student stage, food trucks, and a 22:00 curfew that nobody believes. Campus plus-one rules apply.",
				"community", t0.plusDays(3).withHour(14), t0.plusDays(3).withHour(22),
				"Wits Matrix", "1 Jan Smuts Ave, Braamfontein", "Johannesburg",
				new BigDecimal("-26.192000"), new BigDecimal("28.030000"), "none",
				"https://images.unsplash.com/photo-1459749411177-04aa270384e4?auto=format&fit=crop&w=1600&q=80");
		TicketType witsGa = type(wits, "Student GA", "80", 1200, "Valid student card at the gate.");
		type(wits, "Guest Pass", "140", 200, "Non-student entry.");

		Event soccer = event(org, "Alexandra Street Soccer Cup",
				"Knockout football on the street. Teams of 5. Medals, a DJ between games, and a final under floodlights.",
				"sports", t0.plusDays(11).withHour(9), t0.plusDays(11).withHour(18),
				"Pan Africa Mall precinct", "2nd Ave, Alexandra", "Johannesburg",
				new BigDecimal("-26.103000"), new BigDecimal("28.100000"), "none",
				"https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1600&q=80");
		type(soccer, "Spectator", "50", 800, "Sideline access.");
		type(soccer, "Player Entry", "120", 160, "Includes kit number and lunch voucher.");

		Event jazz = event(org, "Khayelitsha Jazz Picnic",
				"Blankets, brass, and sunset over the Cape Flats. Bring your own picnic. Gates 12:00.",
				"music", t0.plusDays(20).withHour(12), t0.plusDays(20).withHour(20),
				"Lookout Hill", "Mew Way, Khayelitsha", "Cape Town",
				new BigDecimal("-34.040000"), new BigDecimal("18.678000"), "none",
				"https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=1600&q=80");
		type(jazz, "General Admission", "180", 500, "Lawn access.");
		type(jazz, "VIP Blanket Zone", "420", 60, "Reserved patch, welcome drink.");

		Staff s = new Staff();
		s.setOrganizerId(org.getId());
		s.setEventId(amapiano.getId());
		s.setUserId(sipho.getId());
		s.setPhone("0823333333");
		s.setPinHash(encoder.encode("123456"));
		s.setRole("scanner");
		s.setGate("Main");
		s.setValidFrom(amapiano.getStartDateTime().minusHours(6));
		s.setValidUntil(amapiano.getEndDateTime().plusHours(2));
		s.setActive(true);
		staff.save(s);

		Order order = new Order();
		order.setUserId(thabo.getId());
		order.setEventId(amapiano.getId());
		order.setStatus("paid");
		order.setSubtotal(new BigDecimal("350.00"));
		order.setPlatformFee(new BigDecimal("12.50"));
		order.setTotal(new BigDecimal("362.50"));
		order.setPaymentMethod("eft");
		order.setPaymentCompletedAt(OffsetDateTime.now().minusDays(1));
		order.setHoldExpiresAt(OffsetDateTime.now().minusDays(1));
		order = orders.save(order);
		OrderItem item = new OrderItem();
		item.setOrderId(order.getId());
		item.setTicketTypeId(ga.getId());
		item.setQuantity(1);
		item.setUnitPrice(ga.getPrice());
		item.setTotalPrice(ga.getPrice());
		items.save(item);
		ga.setQuantityAvailable(ga.getQuantityAvailable() - 1);
		ga.setQuantitySold(ga.getQuantitySold() + 1);
		types.save(ga);
		Ticket ticket = new Ticket();
		ticket.setOrderId(order.getId());
		ticket.setOrderItemId(item.getId());
		ticket.setTicketTypeId(ga.getId());
		ticket.setEventId(amapiano.getId());
		ticket.setUserId(thabo.getId());
		ticket.setBookingReference("VLATHABO1");
		ticket.setStatus("valid");
		ticket.setQrSeed(Util.randomHex(16));
		tickets.save(ticket);

		Payout p = new Payout();
		p.setOrganizerId(org.getId());
		p.setEventId(amapiano.getId());
		p.setAmount(new BigDecimal("350.00"));
		p.setStatus("pending");
		p.setScheduledFor(OffsetDateTime.now().plusHours(20));
		payouts.save(p);

		org.setTotalEvents(5);
		org.setTotalRevenue(new BigDecimal("350.00"));
		organizers.save(org);
	}

	private User user(String phone, String first, String last, String role, String province) {
		User u = new User();
		u.setPhone(phone);
		u.setFirstName(first);
		u.setLastName(last);
		u.setEmail(first.toLowerCase() + "@vula.test");
		u.grantRole(role);
		u.setRole(role);
		if ("organizer".equals(role)) {
			u.grantRole("buyer"); // demo organiser can switch to buyer
		}
		u.setProvince(province);
		u.setActive(true);
		return users.save(u);
	}

	private Event event(Organizer org, String title, String desc, String cat, OffsetDateTime start, OffsetDateTime end,
			String venue, String address, String city, BigDecimal lat, BigDecimal lng, String age, String banner) {
		Event e = new Event();
		e.setOrganizerId(org.getId());
		e.setTitle(title);
		e.setSlug(Util.slugify(title));
		e.setDescription(desc);
		e.setCategory(cat);
		e.setBannerImageUrl(banner);
		e.setStartDateTime(start);
		e.setEndDateTime(end);
		e.setVenueName(venue);
		e.setVenueAddress(address);
		e.setCity(city);
		e.setLat(lat);
		e.setLng(lng);
		e.setAgeRestriction(age);
		e.setStatus("published");
		e.setPublishedAt(OffsetDateTime.now().minusDays(4));
		e.setFeeAbsorbed(false);
		e.setRefundPolicy("Full refund up to 48 hours before doors. Inside 48 hours, Azantix credit only.");
		e.setTotalCapacity(0);
		return events.save(e);
	}

	private TicketType type(Event e, String name, String price, int qty, String desc) {
		TicketType t = new TicketType();
		t.setEventId(e.getId());
		t.setName(name);
		t.setPrice(new BigDecimal(price));
		t.setQuantityTotal(qty);
		t.setQuantityAvailable(qty);
		t.setDescription(desc);
		t.setMaxPerOrder(10);
		t.setActive(true);
		t = types.save(t);
		e.setTotalCapacity(e.getTotalCapacity() + qty);
		events.save(e);
		return t;
	}
}

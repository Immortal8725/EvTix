package za.vula.api.seed;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.GrowthMath;
import za.vula.api.common.Util;
import za.vula.api.domain.Event;
import za.vula.api.domain.PromoCode;
import za.vula.api.domain.ResaleListing;
import za.vula.api.domain.ScanLog;
import za.vula.api.domain.Ticket;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.User;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.PromoCodeRepo;
import za.vula.api.repo.ResaleListingRepo;
import za.vula.api.repo.ScanLogRepo;
import za.vula.api.repo.StaffRepo;
import za.vula.api.repo.TicketRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.repo.UserRepo;

@Component
@Order(2)
@ConditionalOnProperty(prefix = "vula", name = "demo", havingValue = "true")
public class GrowthSeeder implements CommandLineRunner {
	private final PromoCodeRepo promos;
	private final UserRepo users;
	private final EventRepo events;
	private final OrganizerRepo organizers;
	private final TicketTypeRepo types;
	private final TicketRepo tickets;
	private final ResaleListingRepo listings;
	private final ScanLogRepo scans;
	private final StaffRepo staff;

	public GrowthSeeder(PromoCodeRepo promos, UserRepo users, EventRepo events, OrganizerRepo organizers,
			TicketTypeRepo types, TicketRepo tickets, ResaleListingRepo listings, ScanLogRepo scans, StaffRepo staff) {
		this.promos = promos;
		this.users = users;
		this.events = events;
		this.organizers = organizers;
		this.types = types;
		this.tickets = tickets;
		this.listings = listings;
		this.scans = scans;
		this.staff = staff;
	}

	@Override
	@Transactional
	public void run(String... args) {
		promos.findByCodeIgnoreCase("VULA50").ifPresent(p -> {
			p.setCode("EVTIX50");
			promos.save(p);
		});
		if (promos.count() > 0) {
			return;
		}
		User nomsa = users.findByPhone("0821111111").orElse(null);
		if (nomsa == null) {
			return;
		}
		for (User u : users.findAll()) {
			if (u.getReferralCode() == null) {
				u.setReferralCode(uniqueCode(u));
				if (u.getReferralCredit() == null) {
					u.setReferralCredit(BigDecimal.ZERO);
				}
				users.save(u);
			}
		}
		User thabo = users.findByPhone("0822222222").orElseThrow();
		thabo.setReferralCredit(new BigDecimal("20.00"));
		users.save(thabo);

		var org = organizers.findByUserId(nomsa.getId()).orElseThrow();
		Event amapiano = events.findAll().stream().filter(e -> e.getTitle().startsWith("Amapiano")).findFirst().orElse(null);
		if (amapiano == null) {
			return;
		}

		PromoCode braam = new PromoCode();
		braam.setOrganizerId(org.getId());
		braam.setEventId(amapiano.getId());
		braam.setCode("BRAAM20");
		braam.setDiscountType("percent");
		braam.setValue(new BigDecimal("20"));
		braam.setMaxRedemptions(80);
		braam.setMinSubtotal(new BigDecimal("100"));
		braam.setActive(true);
		promos.save(braam);

		PromoCode fifty = new PromoCode();
		fifty.setOrganizerId(org.getId());
		fifty.setCode("EVTIX50");
		fifty.setDiscountType("fixed");
		fifty.setValue(new BigDecimal("50"));
		fifty.setMaxRedemptions(200);
		fifty.setMinSubtotal(BigDecimal.ZERO);
		fifty.setActive(true);
		promos.save(fifty);

		TicketType ga = types.findByEventIdOrderBySortOrderAsc(amapiano.getId()).stream()
				.filter(t -> t.getName().startsWith("General")).findFirst().orElseThrow();
		User sipho = users.findByPhone("0823333333").orElseThrow();
		User aisha = users.findByPhone("0824444444").orElseThrow();

		Ticket listed = issue(ga, amapiano, sipho, "VLASIPHO1", "listed");
		ResaleListing listing = new ResaleListing();
		listing.setTicketId(listed.getId());
		listing.setSellerId(sipho.getId());
		listing.setEventId(amapiano.getId());
		listing.setTicketTypeId(ga.getId());
		listing.setFaceValue(ga.getPrice());
		listing.setAskingPrice(new BigDecimal("380.00"));
		listing.setStatus("listed");
		listings.save(listing);

		var staffRow = staff.findByEventId(amapiano.getId()).stream().findFirst().orElse(null);
		String[] gates = { "Main", "Main", "Main", "VIP", "VIP", "Side", "Side", "Street", "Main", "VIP" };
		for (int i = 0; i < 18; i++) {
			Ticket t = issue(ga, amapiano, aisha, null, "used");
			t.setScanCount(1);
			t.setLastScannedAt(OffsetDateTime.now().minusMinutes(15L * (18 - i)));
			t.setLastScannedGate(gates[i % gates.length]);
			tickets.save(t);
			ScanLog log = new ScanLog();
			log.setTicketId(t.getId());
			log.setEventId(amapiano.getId());
			if (staffRow != null) {
				log.setStaffId(staffRow.getId());
			}
			log.setGate(gates[i % gates.length]);
			log.setScanMethod("qr");
			log.setResult(i == 5 ? "duplicate" : "valid");
			log.setScannedAt(OffsetDateTime.now().minusMinutes(12L * (18 - i)));
			scans.save(log);
		}
	}

	private Ticket issue(TicketType ga, Event event, User owner, String ref, String status) {
		ga.setQuantityAvailable(Math.max(0, ga.getQuantityAvailable() - 1));
		ga.setQuantitySold(ga.getQuantitySold() + 1);
		types.save(ga);
		Ticket t = new Ticket();
		t.setTicketTypeId(ga.getId());
		t.setEventId(event.getId());
		t.setUserId(owner.getId());
		t.setBookingReference(ref == null ? Util.bookingRef() : ref);
		t.setStatus(status);
		t.setQrSeed(Util.randomHex(16));
		return tickets.save(t);
	}

	private String uniqueCode(User u) {
		String code = GrowthMath.referralCode(u.getFirstName(), u.getPhone());
		int n = 0;
		while (users.existsByReferralCodeIgnoreCase(code) && n++ < 6) {
			code = GrowthMath.referralCode(u.getFirstName(), u.getPhone()) + n;
		}
		return code;
	}
}

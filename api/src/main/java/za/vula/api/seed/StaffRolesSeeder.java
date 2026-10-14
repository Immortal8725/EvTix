package za.vula.api.seed;

import java.math.BigDecimal;
import java.util.Map;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.ApplicationListener;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.domain.CrewBooking;
import za.vula.api.domain.User;
import za.vula.api.repo.CrewBookingRepo;
import za.vula.api.repo.CrewMemberRepo;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.AccessPolicy;

/**
 * Demo mode only (never in production: StartupGuard refuses demo there). Idempotent, so it also upgrades a demo
 * database that was seeded before the super admin split:
 * 0820000000 becomes SUPER_ADMIN, 0826666666 is a plain ADMIN, crew member 0837001001 gets a shift,
 * and two open reports exist for the admin queue.
 */
@Component
@Order(100)
@ConditionalOnProperty(prefix = "vula", name = "demo", havingValue = "true")
public class StaffRolesSeeder implements ApplicationListener<ApplicationReadyEvent> {
	private final UserRepo users;
	private final CrewMemberRepo members;
	private final CrewBookingRepo bookings;
	private final EventRepo events;
	private final OrganizerRepo organizers;
	private final NamedParameterJdbcTemplate db;

	public StaffRolesSeeder(UserRepo users, CrewMemberRepo members, CrewBookingRepo bookings, EventRepo events,
			OrganizerRepo organizers, NamedParameterJdbcTemplate db) {
		this.users = users;
		this.members = members;
		this.bookings = bookings;
		this.events = events;
		this.organizers = organizers;
		this.db = db;
	}

	@Override
	@Transactional
	public void onApplicationEvent(ApplicationReadyEvent event) {
		users.findByPhone("0820000000").ifPresent(u -> {
			if (!u.grantedRoles().contains(AccessPolicy.SUPER_ADMIN)) {
				u.grantRole(AccessPolicy.SUPER_ADMIN);
				u.setRole(AccessPolicy.SUPER_ADMIN);
				users.save(u);
			}
		});
		if (users.findByPhone("0826666666").isEmpty()) {
			User a = new User();
			a.setPhone("0826666666");
			a.setFirstName("Zanele");
			a.setLastName("Mthembu");
			a.setEmail("zanele@vula.test");
			a.grantRole(AccessPolicy.ADMIN);
			a.setRole(AccessPolicy.ADMIN);
			a.setProvince("KwaZulu-Natal");
			a.setActive(true);
			users.save(a);
		}
		var amapiano = events.findAll().stream()
				.filter(e -> e.getTitle() != null && e.getTitle().startsWith("Amapiano")).findFirst().orElse(null);
		if (amapiano == null) {
			return;
		}
		users.findByPhone("0837001001").flatMap(u -> members.findByUserId(u.getId())).ifPresent(m -> {
			if (bookings.count() == 0) {
				CrewBooking b = new CrewBooking();
				b.setOrganizerId(amapiano.getOrganizerId());
				b.setEventId(amapiano.getId());
				b.setCrewId(m.getId());
				b.setRole("sound");
				b.setShift("Sound check 17:30, doors 19:00 to 02:00");
				b.setRate(new BigDecimal("1800.00"));
				b.setSource("direct");
				b.setStatus("booked");
				bookings.save(b);
			}
		});
		Long reports = db.queryForObject("SELECT COUNT(*) FROM admin_reports", Map.of(), Long.class);
		if (reports != null && reports == 0) {
			User buyer = users.findByPhone("0822222222").orElse(null);
			db.update("INSERT INTO admin_reports (kind, subject_type, subject_id, reporter_id, reason) VALUES "
					+ "('report', 'event', :e, :u, 'Poster says free entry before 21:00 but checkout charges full price.'), "
					+ "('dispute', 'event', :e, :u, 'Paid twice for one General Admission ticket. Please check.')",
					new MapSqlParameterSource().addValue("e", amapiano.getId()).addValue("u", buyer == null ? null : buyer.getId()));
		}
	}
}
